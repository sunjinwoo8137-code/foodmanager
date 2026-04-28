
-- Roles enum + user_roles table (separate, secure)
CREATE TYPE public.app_role AS ENUM ('admin', 'student');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  roll_number TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  department TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

-- Meal type enum
CREATE TYPE public.meal_type AS ENUM ('breakfast', 'lunch', 'snacks');

-- Votes table
CREATE TABLE public.votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  meal_type public.meal_type NOT NULL,
  meal_date DATE NOT NULL,
  will_eat BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, meal_type, meal_date)
);

-- Admin overrides for meal voting (force open / force close)
CREATE TABLE public.meal_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meal_type public.meal_type NOT NULL,
  meal_date DATE NOT NULL,
  -- 'open' forces voting open, 'closed' forces voting closed, NULL row = use schedule
  state TEXT NOT NULL CHECK (state IN ('open','closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (meal_type, meal_date)
);

-- Security definer role check function
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

-- Trigger: on new auth.users insert, create profile + assign role.
-- First user becomes admin, others student.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
  v_role public.app_role;
BEGIN
  INSERT INTO public.profiles (id, roll_number, name, department)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'roll_number', NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'name', 'Student'),
    COALESCE(NEW.raw_user_meta_data->>'department', 'N/A')
  );

  SELECT COUNT(*) INTO v_count FROM public.user_roles WHERE role = 'admin';
  IF v_count = 0 THEN
    v_role := 'admin';
  ELSE
    v_role := 'student';
  END IF;

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, v_role);
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- updated_at trigger for votes & overrides
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER votes_updated_at BEFORE UPDATE ON public.votes
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER overrides_updated_at BEFORE UPDATE ON public.meal_overrides
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_overrides ENABLE ROW LEVEL SECURITY;

-- Profiles: user can view own; admin can view all
CREATE POLICY "profiles_select_own" ON public.profiles
FOR SELECT TO authenticated
USING (auth.uid() = id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "profiles_update_own" ON public.profiles
FOR UPDATE TO authenticated
USING (auth.uid() = id);

-- user_roles: user can view own; admin can view all
CREATE POLICY "user_roles_select" ON public.user_roles
FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- Votes
CREATE POLICY "votes_select_own_or_admin" ON public.votes
FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "votes_insert_own" ON public.votes
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "votes_update_own" ON public.votes
FOR UPDATE TO authenticated
USING (auth.uid() = user_id);

-- Overrides: anyone authenticated can read; only admin writes
CREATE POLICY "overrides_select_all" ON public.meal_overrides
FOR SELECT TO authenticated USING (true);

CREATE POLICY "overrides_admin_insert" ON public.meal_overrides
FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "overrides_admin_update" ON public.meal_overrides
FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "overrides_admin_delete" ON public.meal_overrides
FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

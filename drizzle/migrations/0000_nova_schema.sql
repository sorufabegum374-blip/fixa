CREATE TABLE IF NOT EXISTS public.nova_memories (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content text NOT NULL, category text NOT NULL DEFAULT 'general', created_at timestamptz DEFAULT now(), user_id uuid NOT NULL DEFAULT auth.uid());
CREATE INDEX IF NOT EXISTS nova_memories_user ON public.nova_memories (user_id, created_at DESC);
GRANT SELECT, INSERT, DELETE ON public.nova_memories TO authenticated;
GRANT ALL ON public.nova_memories TO service_role;
ALTER TABLE public.nova_memories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own memories select" ON public.nova_memories FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own memories insert" ON public.nova_memories FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own memories delete" ON public.nova_memories FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE public.minecraft_sources (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, url text UNIQUE NOT NULL, source_type text NOT NULL CHECK (source_type IN ('official','community')), license text NOT NULL DEFAULT 'Reuse not verified; original summaries only', license_url text, attribution text NOT NULL, published_at timestamptz, retrieved_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.minecraft_sources TO anon, authenticated; GRANT ALL ON public.minecraft_sources TO service_role;
ALTER TABLE public.minecraft_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY sources_public_read ON public.minecraft_sources FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.minecraft_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_id uuid NOT NULL REFERENCES public.minecraft_sources(id), category text NOT NULL CHECK (category IN ('blocks','items','mobs','commands','recipes','mechanics','addons','json','script-api')), topic text NOT NULL, summary text NOT NULL, min_version text, max_version text, channel text NOT NULL DEFAULT 'stable' CHECK (channel IN ('stable','preview','both')), compatibility_status text NOT NULL DEFAULT 'unknown' CHECK (compatibility_status IN ('verified','unknown')), api_module text, api_version text, experiments text[] NOT NULL DEFAULT '{}', published boolean NOT NULL DEFAULT true, verified_at timestamptz NOT NULL DEFAULT now(), search_text tsvector GENERATED ALWAYS AS (to_tsvector('english', topic || ' ' || summary || ' ' || category)) STORED);
GRANT SELECT ON public.minecraft_entries TO anon, authenticated; GRANT ALL ON public.minecraft_entries TO service_role;
ALTER TABLE public.minecraft_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY entries_public_read ON public.minecraft_entries FOR SELECT TO anon, authenticated USING (published);
CREATE INDEX minecraft_entries_search ON public.minecraft_entries USING gin(search_text);

CREATE TABLE public.minecraft_chunks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_id uuid NOT NULL REFERENCES public.minecraft_entries(id), content text NOT NULL, embedding extensions.vector(3072) NOT NULL, embedding_model text NOT NULL DEFAULT 'google/gemini-embedding-2', chunk_index integer NOT NULL DEFAULT 0, UNIQUE(entry_id, chunk_index));
GRANT SELECT ON public.minecraft_chunks TO authenticated; GRANT ALL ON public.minecraft_chunks TO service_role;
ALTER TABLE public.minecraft_chunks ENABLE ROW LEVEL SECURITY;
CREATE POLICY chunks_read ON public.minecraft_chunks FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.minecraft_entries e WHERE e.id=entry_id AND e.published));
CREATE INDEX minecraft_chunk_vectors ON public.minecraft_chunks USING hnsw ((embedding::extensions.halfvec(3072)) extensions.halfvec_cosine_ops);

CREATE TABLE public.minecraft_ai_state (integration text PRIMARY KEY, reason text NOT NULL, status integer NOT NULL, blocked_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.minecraft_ai_state TO service_role;
ALTER TABLE public.minecraft_ai_state ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.minecraft_version_parts(v text) RETURNS integer[] LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT ARRAY[(string_to_array(v,'.'))[1]::integer, COALESCE((string_to_array(v,'.'))[2]::integer,0), COALESCE((string_to_array(v,'.'))[3]::integer,0), COALESCE((string_to_array(v,'.'))[4]::integer,0)] $$;
CREATE OR REPLACE FUNCTION public.search_minecraft(query_text text DEFAULT '', target_version text DEFAULT '', target_channel text DEFAULT 'stable', filter_category text DEFAULT '', filter_source text DEFAULT '', query_embedding extensions.vector(3072) DEFAULT NULL) RETURNS TABLE(id uuid, source_id uuid, topic text, category text, summary text, min_version text, max_version text, channel text, compatibility_status text, api_module text, api_version text, verified_at timestamptz, score double precision) LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,extensions AS $$
SELECT e.id,e.source_id,e.topic,e.category,e.summary,e.min_version,e.max_version,e.channel,e.compatibility_status,e.api_module,e.api_version,e.verified_at,
(ts_rank(e.search_text,websearch_to_tsquery('english',query_text))::double precision + COALESCE((SELECT max(1-(c.embedding::extensions.halfvec(3072) <=> query_embedding::extensions.halfvec(3072))) FROM public.minecraft_chunks c WHERE c.entry_id=e.id AND query_embedding IS NOT NULL),0)) AS score
FROM public.minecraft_entries e JOIN public.minecraft_sources s ON s.id=e.source_id
WHERE e.published AND (filter_category='' OR e.category=filter_category) AND (filter_source='' OR s.source_type=filter_source)
AND (e.channel=target_channel OR e.channel='both')
AND (target_version='' OR ((e.min_version IS NULL OR public.minecraft_version_parts(e.min_version)<=public.minecraft_version_parts(target_version)) AND (e.max_version IS NULL OR public.minecraft_version_parts(e.max_version)>=public.minecraft_version_parts(target_version))))
AND (query_text='' OR e.search_text @@ websearch_to_tsquery('english',query_text) OR query_embedding IS NOT NULL)
ORDER BY score DESC,e.topic LIMIT 12 $$;
REVOKE ALL ON FUNCTION public.search_minecraft(text,text,text,text,text,extensions.vector) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_minecraft(text,text,text,text,text,extensions.vector) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.minecraft_version_parts(text) TO authenticated, service_role;

CREATE TABLE public.pack_generations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, kind text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX pack_generations_user_time ON public.pack_generations (user_id, created_at DESC);
GRANT SELECT, INSERT ON public.pack_generations TO authenticated;
GRANT ALL ON public.pack_generations TO service_role;
ALTER TABLE public.pack_generations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.pack_generations FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own insert" ON public.pack_generations FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.saved_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  kind text NOT NULL CHECK (kind IN ('resource','behavior','addon','shader','script')),
  description text NOT NULL DEFAULT '',
  latest_version integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX saved_projects_user ON public.saved_projects (user_id, updated_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_projects TO authenticated;
GRANT ALL ON public.saved_projects TO service_role;
ALTER TABLE public.saved_projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own projects select" ON public.saved_projects FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own projects insert" ON public.saved_projects FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own projects update" ON public.saved_projects FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own projects delete" ON public.saved_projects FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.saved_project_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.saved_projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  version integer NOT NULL CHECK (version > 0),
  storage_path text NOT NULL,
  file_count integer NOT NULL DEFAULT 0,
  min_engine text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, version)
);
GRANT SELECT, INSERT, DELETE ON public.saved_project_versions TO authenticated;
GRANT ALL ON public.saved_project_versions TO service_role;
ALTER TABLE public.saved_project_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own versions select" ON public.saved_project_versions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own versions insert" ON public.saved_project_versions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.saved_projects p WHERE p.id = project_id AND p.user_id = auth.uid()) AND storage_path LIKE auth.uid()::text || '/%');
CREATE POLICY "own versions delete" ON public.saved_project_versions FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.bump_saved_project() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.saved_projects SET latest_version = GREATEST(latest_version, NEW.version), updated_at = now() WHERE id = NEW.project_id AND user_id = NEW.user_id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.bump_saved_project() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER saved_project_versions_bump AFTER INSERT ON public.saved_project_versions FOR EACH ROW EXECUTE FUNCTION public.bump_saved_project();

CREATE POLICY "own saved project files read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'saved-projects' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "own saved project files insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'saved-projects' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "own saved project files delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'saved-projects' AND (storage.foldername(name))[1] = auth.uid()::text);

INSERT INTO public.minecraft_sources (id, title, url, source_type, attribution) VALUES
('a1000000-0000-4000-8000-000000000001','Minecraft Creator Documentation','https://learn.microsoft.com/en-us/minecraft/creator/','official','Microsoft / Minecraft'),
('a1000000-0000-4000-8000-000000000002','Vibrant Visuals documentation','https://learn.microsoft.com/en-us/minecraft/creator/documents/vibrantvisuals/','official','Microsoft / Minecraft'),
('a1000000-0000-4000-8000-000000000003','Script API reference','https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/','official','Microsoft / Minecraft'),
('a1000000-0000-4000-8000-000000000004','Minecraft Wiki – Add-on','https://minecraft.wiki/w/Add-on','community','Minecraft Wiki contributors')
ON CONFLICT (url) DO NOTHING;

INSERT INTO public.minecraft_entries (source_id, category, topic, summary, min_version, channel, compatibility_status, api_module, api_version) VALUES
('a1000000-0000-4000-8000-000000000001','addons','Pack manifest basics','Every pack needs manifest.json with format_version 2, a header (name, description, uuid, version, min_engine_version) and modules. Resource packs use module type "resources"; behavior packs use "data". Each header and module needs its own unique UUID. Link a BP to its RP by listing the RP header uuid and version under "dependencies".','1.20.0','both','verified',NULL,NULL),
('a1000000-0000-4000-8000-000000000001','addons','Installing .mcpack and .mcaddon files','Zip a single pack folder and rename it to .mcpack, or zip both BP and RP folders and rename to .mcaddon. Opening the file imports it into Minecraft. Then activate the packs in world settings under Behavior Packs and Resource Packs.','1.16.0','both','verified',NULL,NULL),
('a1000000-0000-4000-8000-000000000001','json','Custom entity files','A custom mob needs a server file in BP/entities/<name>.json (minecraft:entity with description.identifier, components such as minecraft:health, minecraft:movement and behaviors) and a client file in RP/entity/<name>.entity.json pointing to geometry, textures and render controllers.','1.20.0','both','verified',NULL,NULL),
('a1000000-0000-4000-8000-000000000001','items','Custom items','Custom items live in BP/items/<name>.json with format_version "1.20.80" or newer, description.identifier like "nova:ruby" and components such as minecraft:icon, minecraft:max_stack_size and minecraft:display_name. The icon texture short name maps through RP/textures/item_texture.json.','1.20.80','both','verified',NULL,NULL),
('a1000000-0000-4000-8000-000000000001','blocks','Custom blocks','Custom blocks live in BP/blocks/<name>.json with minecraft:geometry, minecraft:material_instances, minecraft:destructible_by_mining and minecraft:collision_box components. Textures map through RP/textures/terrain_texture.json.','1.20.60','both','verified',NULL,NULL),
('a1000000-0000-4000-8000-000000000001','recipes','Crafting recipes','Recipes go in BP/recipes/. Use minecraft:recipe_shaped with a pattern, key and result, or minecraft:recipe_shapeless with ingredients. Add "tags": ["crafting_table"] so the recipe appears in the crafting table.','1.20.0','both','verified',NULL,NULL),
('a1000000-0000-4000-8000-000000000001','commands','Function files','Function files are .mcfunction text files in BP/functions/ with one command per line, no leading slash. Run them with /function <path>. List functions in BP/functions/tick.json to run them every tick.','1.16.0','both','verified',NULL,NULL),
('a1000000-0000-4000-8000-000000000002','addons','Shaders on current Bedrock','Since the RenderDragon engine, classic shader packs that replace .material.bin files are not supported and may break or be blocked. Supported visual customization uses resource packs: fog files, and with Vibrant Visuals, lighting, atmospherics, color grading, water and PBR texture sets. Add capabilities ["pbr"] to the RP manifest to use PBR features.','1.21.80','both','verified',NULL,NULL),
('a1000000-0000-4000-8000-000000000002','json','Vibrant Visuals lighting and atmosphere','Vibrant Visuals packs can define RP/lighting/global.json for sun, moon and ambient light, RP/atmospherics/atmospherics.json for sky and fog scattering, RP/color_grading/color_grading.json for tone mapping, and RP/water/water.json for water appearance.','1.21.80','both','verified',NULL,NULL),
('a1000000-0000-4000-8000-000000000002','json','PBR texture sets','A texture set file RP/textures/blocks/<name>.texture_set.json lists color, metalness_emissive_roughness (MER) and normal or heightmap layers, letting blocks look shiny, glowing or bumpy with Vibrant Visuals or ray tracing.','1.21.80','both','verified',NULL,NULL),
('a1000000-0000-4000-8000-000000000003','script-api','Script API setup','Add a "script" module to the BP manifest with language "javascript" and an entry file like scripts/main.js, and a dependency on @minecraft/server. Scripts can listen to events like world.afterEvents.playerSpawn and run code each tick with system.runInterval.','1.21.0','both','verified','@minecraft/server','1.11.0'),
('a1000000-0000-4000-8000-000000000004','mechanics','Resource vs behavior packs','Resource packs change how the game looks and sounds (textures, models, sounds, UI, languages). Behavior packs change how the game works (mobs, items, blocks, loot, recipes, functions, scripts). An add-on is usually a pair of both.','1.16.0','both','verified',NULL,NULL);

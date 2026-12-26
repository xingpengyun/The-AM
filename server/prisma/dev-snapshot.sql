--
-- PostgreSQL database dump
--

\restrict OEYpIMkSFx3F15P3KKrfJHScgpTHGB6Cdx9qfuIjCZ0odivmEtTDBJH0nEfPHuj

-- Dumped from database version 16.16 (Debian 16.16-1.pgdg13+1)
-- Dumped by pg_dump version 16.16 (Debian 16.16-1.pgdg13+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.sys_user_scopes DROP CONSTRAINT IF EXISTS sys_user_scopes_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.store_task_records DROP CONSTRAINT IF EXISTS store_task_records_store_id_fkey;
ALTER TABLE IF EXISTS ONLY public.store_task_communications DROP CONSTRAINT IF EXISTS store_task_communications_task_record_id_fkey;
ALTER TABLE IF EXISTS ONLY public.location_comments DROP CONSTRAINT IF EXISTS location_comments_review_id_fkey;
ALTER TABLE IF EXISTS ONLY public.gantt_schedules DROP CONSTRAINT IF EXISTS gantt_schedules_lane_id_fkey;
ALTER TABLE IF EXISTS ONLY public.courseware_items DROP CONSTRAINT IF EXISTS courseware_items_category_id_fkey;
DROP INDEX IF EXISTS public.training_assignments_store_id_idx;
DROP INDEX IF EXISTS public.training_assignments_status_idx;
DROP INDEX IF EXISTS public.sys_users_username_key;
DROP INDEX IF EXISTS public.sys_users_status_idx;
DROP INDEX IF EXISTS public.sys_users_role_idx;
DROP INDEX IF EXISTS public.sys_user_scopes_user_id_scope_type_scope_key_key;
DROP INDEX IF EXISTS public.sys_user_scopes_user_id_scope_type_idx;
DROP INDEX IF EXISTS public.stores_status_idx;
DROP INDEX IF EXISTS public.stores_province_city_idx;
DROP INDEX IF EXISTS public.stores_pinned_pinned_at_idx;
DROP INDEX IF EXISTS public.stores_dept_idx;
DROP INDEX IF EXISTS public.stores_deleted_at_idx;
DROP INDEX IF EXISTS public.stores_code_key;
DROP INDEX IF EXISTS public.store_task_records_store_id_task_id_key;
DROP INDEX IF EXISTS public.store_task_records_store_id_idx;
DROP INDEX IF EXISTS public.store_task_communications_task_record_id_idx;
DROP INDEX IF EXISTS public.store_staff_accounts_store_id_idx;
DROP INDEX IF EXISTS public.store_staff_accounts_status_idx;
DROP INDEX IF EXISTS public.store_staff_accounts_phone_key;
DROP INDEX IF EXISTS public.pipeline_cases_handoff_status_idx;
DROP INDEX IF EXISTS public.pipeline_cases_dept_idx;
DROP INDEX IF EXISTS public.pipeline_cases_deleted_at_idx;
DROP INDEX IF EXISTS public.patrol_reports_inspector_user_idx;
DROP INDEX IF EXISTS public.patrol_reports_category_store_id_idx;
DROP INDEX IF EXISTS public.location_reviews_status_idx;
DROP INDEX IF EXISTS public.location_comments_review_id_idx;
DROP INDEX IF EXISTS public.kefu_store_filings_status_idx;
DROP INDEX IF EXISTS public.gantt_schedules_store_id_idx;
DROP INDEX IF EXISTS public.gantt_schedules_board_lane_id_idx;
DROP INDEX IF EXISTS public.gantt_lanes_board_idx;
DROP INDEX IF EXISTS public.courseware_items_category_id_idx;
DROP INDEX IF EXISTS public.app_notifications_recipient_name_read_idx;
DROP INDEX IF EXISTS public.app_notifications_dept_idx;
ALTER TABLE IF EXISTS ONLY public.training_assignments DROP CONSTRAINT IF EXISTS training_assignments_pkey;
ALTER TABLE IF EXISTS ONLY public.sys_users DROP CONSTRAINT IF EXISTS sys_users_pkey;
ALTER TABLE IF EXISTS ONLY public.sys_user_scopes DROP CONSTRAINT IF EXISTS sys_user_scopes_pkey;
ALTER TABLE IF EXISTS ONLY public.sys_login_guards DROP CONSTRAINT IF EXISTS sys_login_guards_pkey;
ALTER TABLE IF EXISTS ONLY public.stores DROP CONSTRAINT IF EXISTS stores_pkey;
ALTER TABLE IF EXISTS ONLY public.store_task_records DROP CONSTRAINT IF EXISTS store_task_records_pkey;
ALTER TABLE IF EXISTS ONLY public.store_task_communications DROP CONSTRAINT IF EXISTS store_task_communications_pkey;
ALTER TABLE IF EXISTS ONLY public.store_staff_accounts DROP CONSTRAINT IF EXISTS store_staff_accounts_pkey;
ALTER TABLE IF EXISTS ONLY public.pipeline_cases DROP CONSTRAINT IF EXISTS pipeline_cases_pkey;
ALTER TABLE IF EXISTS ONLY public.patrol_reports DROP CONSTRAINT IF EXISTS patrol_reports_pkey;
ALTER TABLE IF EXISTS ONLY public.location_reviews DROP CONSTRAINT IF EXISTS location_reviews_pkey;
ALTER TABLE IF EXISTS ONLY public.location_comments DROP CONSTRAINT IF EXISTS location_comments_pkey;
ALTER TABLE IF EXISTS ONLY public.kefu_store_tasks DROP CONSTRAINT IF EXISTS kefu_store_tasks_pkey;
ALTER TABLE IF EXISTS ONLY public.kefu_store_filings DROP CONSTRAINT IF EXISTS kefu_store_filings_pkey;
ALTER TABLE IF EXISTS ONLY public.kefu_milestone_rules DROP CONSTRAINT IF EXISTS kefu_milestone_rules_pkey;
ALTER TABLE IF EXISTS ONLY public.gantt_schedules DROP CONSTRAINT IF EXISTS gantt_schedules_pkey;
ALTER TABLE IF EXISTS ONLY public.gantt_lanes DROP CONSTRAINT IF EXISTS gantt_lanes_pkey;
ALTER TABLE IF EXISTS ONLY public.courseware_items DROP CONSTRAINT IF EXISTS courseware_items_pkey;
ALTER TABLE IF EXISTS ONLY public.course_categories DROP CONSTRAINT IF EXISTS course_categories_pkey;
ALTER TABLE IF EXISTS ONLY public.app_notifications DROP CONSTRAINT IF EXISTS app_notifications_pkey;
ALTER TABLE IF EXISTS ONLY public.app_kv_states DROP CONSTRAINT IF EXISTS app_kv_states_pkey;
DROP TABLE IF EXISTS public.training_assignments;
DROP TABLE IF EXISTS public.sys_users;
DROP TABLE IF EXISTS public.sys_user_scopes;
DROP TABLE IF EXISTS public.sys_login_guards;
DROP TABLE IF EXISTS public.stores;
DROP TABLE IF EXISTS public.store_task_records;
DROP TABLE IF EXISTS public.store_task_communications;
DROP TABLE IF EXISTS public.store_staff_accounts;
DROP TABLE IF EXISTS public.pipeline_cases;
DROP TABLE IF EXISTS public.patrol_reports;
DROP TABLE IF EXISTS public.location_reviews;
DROP TABLE IF EXISTS public.location_comments;
DROP TABLE IF EXISTS public.kefu_store_tasks;
DROP TABLE IF EXISTS public.kefu_store_filings;
DROP TABLE IF EXISTS public.kefu_milestone_rules;
DROP TABLE IF EXISTS public.gantt_schedules;
DROP TABLE IF EXISTS public.gantt_lanes;
DROP TABLE IF EXISTS public.courseware_items;
DROP TABLE IF EXISTS public.course_categories;
DROP TABLE IF EXISTS public.app_notifications;
DROP TABLE IF EXISTS public.app_kv_states;
SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: app_kv_states; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_kv_states (
    key text NOT NULL,
    value text NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: app_notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_notifications (
    id text NOT NULL,
    recipient_name text NOT NULL,
    kind text DEFAULT 'lead_assign'::text NOT NULL,
    target_role text,
    target_path text,
    case_id text DEFAULT ''::text NOT NULL,
    customer_title text DEFAULT ''::text NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    assigned_by text DEFAULT ''::text NOT NULL,
    dept text DEFAULT 'zhaoshang'::text NOT NULL,
    read boolean DEFAULT false NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: course_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.course_categories (
    id text NOT NULL,
    name text NOT NULL,
    tone text DEFAULT 'blue'::text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: courseware_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.courseware_items (
    id text NOT NULL,
    category_id text NOT NULL,
    title text NOT NULL,
    type text DEFAULT 'video'::text NOT NULL,
    media_url text DEFAULT ''::text NOT NULL,
    poster_url text DEFAULT ''::text NOT NULL,
    duration_sec integer DEFAULT 0 NOT NULL,
    extra_json jsonb,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: gantt_lanes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gantt_lanes (
    id text NOT NULL,
    board text DEFAULT 'peixun'::text NOT NULL,
    name text NOT NULL,
    capacity integer DEFAULT 4 NOT NULL,
    tone text DEFAULT 'violet'::text NOT NULL,
    manager_name text,
    supervisor_username text,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: gantt_schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gantt_schedules (
    id text NOT NULL,
    board text DEFAULT 'peixun'::text NOT NULL,
    lane_id text NOT NULL,
    store_id text DEFAULT ''::text NOT NULL,
    store_name text DEFAULT ''::text NOT NULL,
    title text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    start_date text NOT NULL,
    end_date text NOT NULL,
    tone text DEFAULT 'violet'::text NOT NULL,
    task_kind text DEFAULT 'opening'::text NOT NULL,
    assignees_json jsonb DEFAULT '[]'::jsonb NOT NULL,
    completed boolean DEFAULT false NOT NULL,
    locked boolean DEFAULT false NOT NULL,
    assessment_json jsonb,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: kefu_milestone_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kefu_milestone_rules (
    id text DEFAULT 'default'::text NOT NULL,
    rules_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: kefu_store_filings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kefu_store_filings (
    store_id text NOT NULL,
    store_name text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    data_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    submitted_by text,
    submitted_at timestamp(3) without time zone,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: kefu_store_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kefu_store_tasks (
    store_id text NOT NULL,
    store_name text DEFAULT ''::text NOT NULL,
    tasks_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    updated_by text DEFAULT ''::text NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: location_comments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.location_comments (
    id text NOT NULL,
    review_id text NOT NULL,
    author text NOT NULL,
    role_label text DEFAULT ''::text NOT NULL,
    content text NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: location_reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.location_reviews (
    id text NOT NULL,
    mall_name text NOT NULL,
    address text DEFAULT ''::text NOT NULL,
    province text DEFAULT ''::text NOT NULL,
    city text DEFAULT ''::text NOT NULL,
    lng double precision DEFAULT 0 NOT NULL,
    lat double precision DEFAULT 0 NOT NULL,
    submitter text DEFAULT ''::text NOT NULL,
    supervisor text DEFAULT ''::text NOT NULL,
    remark text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: patrol_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.patrol_reports (
    id text NOT NULL,
    category text DEFAULT 'offline'::text NOT NULL,
    store_id text NOT NULL,
    store_name text NOT NULL,
    inspector_name text NOT NULL,
    inspector_user text DEFAULT ''::text NOT NULL,
    score integer DEFAULT 100 NOT NULL,
    status text DEFAULT 'submitted'::text NOT NULL,
    summary text DEFAULT ''::text NOT NULL,
    payload_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: pipeline_cases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pipeline_cases (
    id text NOT NULL,
    dept text NOT NULL,
    title text NOT NULL,
    assignee text DEFAULT ''::text NOT NULL,
    handoff_status text DEFAULT 'draft'::text NOT NULL,
    submitted_by text,
    reject_reason text,
    handed_over_at timestamp(3) without time zone,
    handoff_from text,
    current_task_id text DEFAULT ''::text NOT NULL,
    steps_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL,
    deleted_at timestamp(3) without time zone
);


--
-- Name: store_staff_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_staff_accounts (
    id text NOT NULL,
    store_id text DEFAULT ''::text NOT NULL,
    store_name text NOT NULL,
    region text DEFAULT ''::text NOT NULL,
    name text NOT NULL,
    phone text NOT NULL,
    role text DEFAULT '店员'::text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    can_view_sop boolean DEFAULT true NOT NULL,
    created_by text DEFAULT ''::text NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: store_task_communications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_task_communications (
    id text NOT NULL,
    task_record_id text NOT NULL,
    channel text DEFAULT 'phone'::text NOT NULL,
    summary text NOT NULL,
    at text NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: store_task_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_task_records (
    id text NOT NULL,
    store_id text NOT NULL,
    task_id text NOT NULL,
    result text DEFAULT 'pass'::text NOT NULL,
    status text DEFAULT 'done'::text NOT NULL,
    executor text DEFAULT ''::text NOT NULL,
    completed_at text DEFAULT ''::text NOT NULL,
    partner_confirm text DEFAULT ''::text NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    checked boolean DEFAULT false NOT NULL,
    attachments jsonb,
    extra_json jsonb,
    submitted_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: stores; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stores (
    id text NOT NULL,
    code text,
    name text NOT NULL,
    status text DEFAULT '筹备中'::text NOT NULL,
    dept text DEFAULT 'zhaoshang'::text NOT NULL,
    current_stage text DEFAULT 's1'::text NOT NULL,
    province text DEFAULT ''::text NOT NULL,
    city text DEFAULT ''::text NOT NULL,
    district text DEFAULT ''::text NOT NULL,
    address text DEFAULT ''::text NOT NULL,
    warehouse text DEFAULT ''::text NOT NULL,
    regional_manager text DEFAULT ''::text NOT NULL,
    franchisee_name text DEFAULT ''::text NOT NULL,
    phone text DEFAULT ''::text NOT NULL,
    opened_at text DEFAULT ''::text NOT NULL,
    source_case_id text,
    pinned boolean DEFAULT false NOT NULL,
    pinned_at timestamp(3) without time zone,
    extra_json jsonb,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL,
    deleted_at timestamp(3) without time zone
);


--
-- Name: sys_login_guards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_login_guards (
    username text NOT NULL,
    failed_count integer DEFAULT 0 NOT NULL,
    locked_until timestamp(3) without time zone,
    last_attempt_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: sys_user_scopes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_user_scopes (
    id text NOT NULL,
    user_id text NOT NULL,
    scope_type text NOT NULL,
    scope_key text NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: sys_users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_users (
    id text NOT NULL,
    username text NOT NULL,
    display_name text NOT NULL,
    password_hash text NOT NULL,
    role text DEFAULT 'member'::text NOT NULL,
    department text,
    status text DEFAULT 'pending'::text NOT NULL,
    is_root_admin boolean DEFAULT false NOT NULL,
    extra_json jsonb,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL,
    deleted_at timestamp(3) without time zone
);


--
-- Name: training_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.training_assignments (
    id text NOT NULL,
    store_id text DEFAULT ''::text NOT NULL,
    store_name text NOT NULL,
    title text NOT NULL,
    course_id text DEFAULT ''::text NOT NULL,
    assignee_name text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    score integer,
    progress_pct integer DEFAULT 0 NOT NULL,
    due_date text DEFAULT ''::text NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Data for Name: app_kv_states; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.app_kv_states (key, value, updated_at) FROM stdin;
bonbon.accounts.v1	[{"username":"admin","displayName":"系统管理员","department":"zhaoshang","departments":["zhaoshang","yingjian","shichang","kefu","peixun","yunnan-sysops","quyu","yunnan-online","compliance"],"role":"admin","permission":"active","modules":["training","course_manage"],"salt":"3Qk3q/91day+Q/CNB8ZwpQ==","hash":"8qs8cm8qqnUr7TrGuBSvD1tpxy+9cH04hUmuuPbWtIU=","iterations":150000,"createdAt":"2026-12-26T03:07:19.540Z","updatedAt":"2026-12-26T03:07:19.540Z"},{"username":"zhaoshang01","displayName":"张招商","department":"zhaoshang","departments":["zhaoshang"],"role":"member","permission":"active","modules":[],"salt":"FL23xHD4kqVdLS0e/a634w==","hash":"GFsHhICpvdjkZLVNn+ARqLGyWCZF6Dnf/hiwqSHlZIo=","iterations":150000,"createdAt":"2026-12-26T03:07:19.540Z","updatedAt":"2026-12-26T03:07:19.540Z"},{"username":"kefu01","displayName":"李客服","department":"kefu","departments":["kefu"],"role":"member","permission":"active","modules":["training"],"salt":"ZWkWo+FI/w8WssBc2bf4AQ==","hash":"/QlFSJDL2jH5fwkKEeWutVGR3f7wx8g6nlnQzca5koo=","iterations":150000,"createdAt":"2026-12-26T03:07:19.540Z","updatedAt":"2026-12-26T03:07:19.540Z"}]	2026-12-26 03:07:19.772
bonbon.last-route	/stores	2026-12-26 03:31:19.142
bonbon:stores-directory:v2	[{"remark":"种子测试门店（招商跟进）","cityTier":"一线","menuPricing":"新一线","managementFee":"3%","cooperationMode":"单店","marketingActivity":"开业满 38 减 8","id":"st-seed-001","code":"MD-0001","name":"广州天河正佳店","status":"筹备中","dept":"zhaoshang","currentStage":"s2","province":"广东省","city":"广州市","district":"天河区","address":"天河路 228 号正佳广场 B1-08","warehouse":"广州仓","regionalManager":"系统管理员","franchiseeName":"陈志远","phone":"13800138001","openedAt":"2027-01-18","pinned":true,"pinnedAt":"2026-12-26T03:07:19.778Z","createdAt":"2026-12-26T03:07:19.780Z","updatedAt":"2026-12-26T03:07:19.780Z"},{"remark":"种子测试门店（营业中）","cityTier":"一线","menuPricing":"旧一线","managementFee":"3%","cooperationMode":"代理","marketingActivity":"暂无活动","id":"st-seed-003","code":"MD-0003","name":"北京朝阳合生汇店","status":"营业中","dept":"quyu","currentStage":"s11","province":"北京市","city":"北京市","district":"朝阳区","address":"西大望路 21 号合生汇 B1-21","warehouse":"北京仓","regionalManager":"系统管理员","franchiseeName":"周明轩","phone":"13800138003","openedAt":"2026-11-20","pinned":false,"createdAt":"2026-12-26T03:07:19.794Z","updatedAt":"2026-12-26T03:07:19.794Z"},{"remark":"种子测试门店（客服筹建）","cityTier":"一线","menuPricing":"新一线","managementFee":"3%","cooperationMode":"单店","marketingActivity":"收藏打卡赠饮","id":"st-seed-002","code":"MD-0002","name":"上海静安大悦城店","status":"筹备中","dept":"kefu","currentStage":"s5","province":"上海市","city":"上海市","district":"静安区","address":"西藏北路 166 号大悦城北座 2F","warehouse":"上海仓","regionalManager":"系统管理员","franchiseeName":"林若曦","phone":"13800138002","openedAt":"2027-01-25","pinned":false,"createdAt":"2026-12-26T03:07:19.788Z","updatedAt":"2026-12-26T03:07:19.788Z"}]	2026-12-26 03:31:19.142
\.


--
-- Data for Name: app_notifications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.app_notifications (id, recipient_name, kind, target_role, target_path, case_id, customer_title, note, assigned_by, dept, read, created_at) FROM stdin;
notif-seed-001	张招商	lead_assign	\N	\N	case-seed-zs-001	广州天河正佳意向客户	新招商线索已分配，请尽快跟进	系统管理员	zhaoshang	f	2026-12-26 03:07:19.95
notif-seed-002	李客服	kefu_handoff	\N	\N	case-seed-kf-001	上海静安大悦城筹建移交	招商已审核通过并移交客服，请安排建档与筹建	系统管理员	kefu	f	2026-12-26 03:07:19.96
\.


--
-- Data for Name: course_categories; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.course_categories (id, name, tone, sort_order, created_at, updated_at) FROM stdin;
cat-seed-sop	门店运营标准 SOP	blue	1	2026-12-26 03:07:19.919	2026-12-26 03:07:19.919
\.


--
-- Data for Name: courseware_items; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.courseware_items (id, category_id, title, type, media_url, poster_url, duration_sec, extra_json, sort_order, created_at, updated_at) FROM stdin;
course-seed-001	cat-seed-sop	前厅服务与出餐标准流程	video			600	\N	1	2026-12-26 03:07:19.929	2026-12-26 03:07:19.929
\.


--
-- Data for Name: gantt_lanes; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.gantt_lanes (id, board, name, capacity, tone, manager_name, supervisor_username, sort_order, created_at, updated_at) FROM stdin;
lane-seed-gz	peixun	广州带训中心店	4	violet	系统管理员	\N	1	2026-12-26 03:07:19.853	2026-12-26 03:07:19.853
\.


--
-- Data for Name: gantt_schedules; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.gantt_schedules (id, board, lane_id, store_id, store_name, title, description, start_date, end_date, tone, task_kind, assignees_json, completed, locked, assessment_json, created_at, updated_at) FROM stdin;
sched-seed-001	peixun	lane-seed-gz	st-seed-002	上海静安大悦城店	上海静安大悦城店 · 开业前培训		2027-01-05	2027-01-13	violet	opening	["林若曦"]	f	f	\N	2026-12-26 03:07:19.864	2026-12-26 03:07:19.864
\.


--
-- Data for Name: kefu_milestone_rules; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.kefu_milestone_rules (id, rules_json, updated_at) FROM stdin;
default	{"design": 25, "filing": 15, "opening": 0, "shipping": 7, "firstOrder": 18}	2026-12-26 03:07:19.825
\.


--
-- Data for Name: kefu_store_filings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.kefu_store_filings (store_id, store_name, status, data_json, submitted_by, submitted_at, updated_at) FROM stdin;
st-seed-002	上海静安大悦城店	draft	{"bankName": "招商银行上海静安支行", "businessPhone": "13800138002"}	\N	\N	2026-12-26 03:07:19.844
\.


--
-- Data for Name: kefu_store_tasks; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.kefu_store_tasks (store_id, store_name, tasks_json, note, updated_by, updated_at) FROM stdin;
st-seed-002	上海静安大悦城店	{"designDone": true, "filingSubmitted": false}	首批物料排期确认中	李客服	2026-12-26 03:07:19.835
\.


--
-- Data for Name: location_comments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.location_comments (id, review_id, author, role_label, content, created_at) FROM stdin;
\.


--
-- Data for Name: location_reviews; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.location_reviews (id, mall_name, address, province, city, lng, lat, submitter, supervisor, remark, status, created_at, updated_at) FROM stdin;
loc-seed-001	广州正佳广场 B1	广州市天河区天河路 228 号	广东省	广州市	113.327	23.132	张招商	系统管理员		pending	2026-12-26 03:07:19.939	2026-12-26 03:07:19.939
\.


--
-- Data for Name: patrol_reports; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.patrol_reports (id, category, store_id, store_name, inspector_name, inspector_user, score, status, summary, payload_json, created_at, updated_at) FROM stdin;
patrol-seed-001	offline	st-seed-003	北京朝阳合生汇店	系统管理员	admin	96	submitted	QSC 检查整体达标，吧台清洁良好	{}	2026-12-26 03:07:19.878	2026-12-26 03:07:19.878
\.


--
-- Data for Name: pipeline_cases; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.pipeline_cases (id, dept, title, assignee, handoff_status, submitted_by, reject_reason, handed_over_at, handoff_from, current_task_id, steps_json, created_at, updated_at, deleted_at) FROM stdin;
case-seed-zs-001	zhaoshang	广州天河正佳意向客户	张招商	draft	\N	\N	\N	\N	zhaoshang:s1:L1	{"zhaoshang:s1:L1": {"a": "陈志远", "b": "13800138001", "c": "广州", "note": "意向高"}}	2026-12-26 03:07:19.812	2026-12-26 03:07:19.812	\N
case-seed-kf-001	kefu	上海静安大悦城筹建移交	李客服	handed_over_kefu	\N	\N	\N	zhaoshang	kefu:s5:1	{}	2026-12-26 03:07:19.819	2026-12-26 03:07:19.819	\N
\.


--
-- Data for Name: store_staff_accounts; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.store_staff_accounts (id, store_id, store_name, region, name, phone, role, status, can_view_sop, created_by, created_at, updated_at) FROM stdin;
staff-seed-001	st-seed-003	北京朝阳合生汇店	北京市 · 朝阳区	王店长	13900139001	店长	active	t	李客服	2026-12-26 03:07:19.894	2026-12-26 03:07:19.894
\.


--
-- Data for Name: store_task_communications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.store_task_communications (id, task_record_id, channel, summary, at, created_at) FROM stdin;
\.


--
-- Data for Name: store_task_records; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.store_task_records (id, store_id, task_id, result, status, executor, completed_at, partner_confirm, note, checked, attachments, extra_json, submitted_at, updated_at) FROM stdin;
cmy3u9i0m000ix6ww73f5qjyk	st-seed-001	zhaoshang:s1:L1	pass	done	张招商	2026-12-20		已完成首轮线索核验与意向登记	t	\N	\N	2026-12-26 03:07:19.798	2026-12-26 03:07:19.798
\.


--
-- Data for Name: stores; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.stores (id, code, name, status, dept, current_stage, province, city, district, address, warehouse, regional_manager, franchisee_name, phone, opened_at, source_case_id, pinned, pinned_at, extra_json, created_at, updated_at, deleted_at) FROM stdin;
st-seed-001	MD-0001	广州天河正佳店	筹备中	zhaoshang	s2	广东省	广州市	天河区	天河路 228 号正佳广场 B1-08	广州仓	系统管理员	陈志远	13800138001	2027-01-18	\N	t	2026-12-26 03:07:19.778	{"remark": "种子测试门店（招商跟进）", "cityTier": "一线", "menuPricing": "新一线", "managementFee": "3%", "cooperationMode": "单店", "marketingActivity": "开业满 38 减 8"}	2026-12-26 03:07:19.78	2026-12-26 03:07:19.78	\N
st-seed-002	MD-0002	上海静安大悦城店	筹备中	kefu	s5	上海市	上海市	静安区	西藏北路 166 号大悦城北座 2F	上海仓	系统管理员	林若曦	13800138002	2027-01-25	\N	f	\N	{"remark": "种子测试门店（客服筹建）", "cityTier": "一线", "menuPricing": "新一线", "managementFee": "3%", "cooperationMode": "单店", "marketingActivity": "收藏打卡赠饮"}	2026-12-26 03:07:19.788	2026-12-26 03:07:19.788	\N
st-seed-003	MD-0003	北京朝阳合生汇店	营业中	quyu	s11	北京市	北京市	朝阳区	西大望路 21 号合生汇 B1-21	北京仓	系统管理员	周明轩	13800138003	2026-11-20	\N	f	\N	{"remark": "种子测试门店（营业中）", "cityTier": "一线", "menuPricing": "旧一线", "managementFee": "3%", "cooperationMode": "代理", "marketingActivity": "暂无活动"}	2026-12-26 03:07:19.794	2026-12-26 03:07:19.794	\N
\.


--
-- Data for Name: sys_login_guards; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.sys_login_guards (username, failed_count, locked_until, last_attempt_at) FROM stdin;
\.


--
-- Data for Name: sys_user_scopes; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.sys_user_scopes (id, user_id, scope_type, scope_key, created_at) FROM stdin;
cmy3u9hmo0001x6wwb3ajhnxw	cmy3u9hm50000x6wwxpuemnad	dept	zhaoshang	2026-12-26 03:07:19.296
cmy3u9hmo0002x6wwrhmrougi	cmy3u9hm50000x6wwxpuemnad	dept	yingjian	2026-12-26 03:07:19.296
cmy3u9hmo0003x6wwprsoylsl	cmy3u9hm50000x6wwxpuemnad	dept	shichang	2026-12-26 03:07:19.296
cmy3u9hmo0004x6wwmxge2bmk	cmy3u9hm50000x6wwxpuemnad	dept	kefu	2026-12-26 03:07:19.296
cmy3u9hmo0005x6wwsx9lmt4j	cmy3u9hm50000x6wwxpuemnad	dept	peixun	2026-12-26 03:07:19.296
cmy3u9hmo0006x6wwuq6g9jzh	cmy3u9hm50000x6wwxpuemnad	dept	yunnan-sysops	2026-12-26 03:07:19.296
cmy3u9hmo0007x6wwoe7c0h33	cmy3u9hm50000x6wwxpuemnad	dept	quyu	2026-12-26 03:07:19.296
cmy3u9hmo0008x6ww6gypbeyz	cmy3u9hm50000x6wwxpuemnad	dept	yunnan-online	2026-12-26 03:07:19.296
cmy3u9hmo0009x6wwdmhuwogc	cmy3u9hm50000x6wwxpuemnad	dept	compliance	2026-12-26 03:07:19.296
cmy3u9hmo000ax6wwfcugkcq8	cmy3u9hm50000x6wwxpuemnad	module	training	2026-12-26 03:07:19.296
cmy3u9hmo000bx6wwvyp5eojo	cmy3u9hm50000x6wwxpuemnad	module	course_manage	2026-12-26 03:07:19.296
cmy3u9hq2000dx6wwmibwf0s9	cmy3u9hpv000cx6www1a7pswu	dept	zhaoshang	2026-12-26 03:07:19.419
cmy3u9ht8000fx6ww21s22krf	cmy3u9hsu000ex6ww4v6ovwlk	dept	kefu	2026-12-26 03:07:19.533
cmy3u9ht8000gx6wwkov2m636	cmy3u9hsu000ex6ww4v6ovwlk	module	training	2026-12-26 03:07:19.533
\.


--
-- Data for Name: sys_users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.sys_users (id, username, display_name, password_hash, role, department, status, is_root_admin, extra_json, created_at, updated_at, deleted_at) FROM stdin;
cmy3u9hm50000x6wwxpuemnad	admin	系统管理员	$2b$10$xdalVamfdPw4pPLtd/7bFuvrpTb2kunfEHsWEiVGb.eZga9yfauBq	admin	zhaoshang	active	t	\N	2026-12-26 03:07:19.277	2026-12-26 03:07:19.277	\N
cmy3u9hpv000cx6www1a7pswu	zhaoshang01	张招商	$2b$10$JNgRCaiHO9ElELytLp0PkOtRQIshxKcOQwYNZoredWXqtbSPN84lq	member	zhaoshang	active	f	\N	2026-12-26 03:07:19.412	2026-12-26 03:07:19.412	\N
cmy3u9hsu000ex6ww4v6ovwlk	kefu01	李客服	$2b$10$XFjyYFm3cV5bv.EXcb2ECulqfZLuY76sp/EdCOAWlnJMz9MTVgMl2	member	kefu	active	f	\N	2026-12-26 03:07:19.518	2026-12-26 03:07:19.518	\N
\.


--
-- Data for Name: training_assignments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.training_assignments (id, store_id, store_name, title, course_id, assignee_name, status, score, progress_pct, due_date, created_at, updated_at) FROM stdin;
assign-seed-001	st-seed-003	北京朝阳合生汇店	新店开业核心 SOP 必修	course-seed-001	王店长	in_progress	\N	60	2027-01-10	2026-12-26 03:07:19.906	2026-12-26 03:07:19.906
\.


--
-- Name: app_kv_states app_kv_states_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_kv_states
    ADD CONSTRAINT app_kv_states_pkey PRIMARY KEY (key);


--
-- Name: app_notifications app_notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_notifications
    ADD CONSTRAINT app_notifications_pkey PRIMARY KEY (id);


--
-- Name: course_categories course_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.course_categories
    ADD CONSTRAINT course_categories_pkey PRIMARY KEY (id);


--
-- Name: courseware_items courseware_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.courseware_items
    ADD CONSTRAINT courseware_items_pkey PRIMARY KEY (id);


--
-- Name: gantt_lanes gantt_lanes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gantt_lanes
    ADD CONSTRAINT gantt_lanes_pkey PRIMARY KEY (id);


--
-- Name: gantt_schedules gantt_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gantt_schedules
    ADD CONSTRAINT gantt_schedules_pkey PRIMARY KEY (id);


--
-- Name: kefu_milestone_rules kefu_milestone_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kefu_milestone_rules
    ADD CONSTRAINT kefu_milestone_rules_pkey PRIMARY KEY (id);


--
-- Name: kefu_store_filings kefu_store_filings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kefu_store_filings
    ADD CONSTRAINT kefu_store_filings_pkey PRIMARY KEY (store_id);


--
-- Name: kefu_store_tasks kefu_store_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kefu_store_tasks
    ADD CONSTRAINT kefu_store_tasks_pkey PRIMARY KEY (store_id);


--
-- Name: location_comments location_comments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.location_comments
    ADD CONSTRAINT location_comments_pkey PRIMARY KEY (id);


--
-- Name: location_reviews location_reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.location_reviews
    ADD CONSTRAINT location_reviews_pkey PRIMARY KEY (id);


--
-- Name: patrol_reports patrol_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patrol_reports
    ADD CONSTRAINT patrol_reports_pkey PRIMARY KEY (id);


--
-- Name: pipeline_cases pipeline_cases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pipeline_cases
    ADD CONSTRAINT pipeline_cases_pkey PRIMARY KEY (id);


--
-- Name: store_staff_accounts store_staff_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_staff_accounts
    ADD CONSTRAINT store_staff_accounts_pkey PRIMARY KEY (id);


--
-- Name: store_task_communications store_task_communications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_task_communications
    ADD CONSTRAINT store_task_communications_pkey PRIMARY KEY (id);


--
-- Name: store_task_records store_task_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_task_records
    ADD CONSTRAINT store_task_records_pkey PRIMARY KEY (id);


--
-- Name: stores stores_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_pkey PRIMARY KEY (id);


--
-- Name: sys_login_guards sys_login_guards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_login_guards
    ADD CONSTRAINT sys_login_guards_pkey PRIMARY KEY (username);


--
-- Name: sys_user_scopes sys_user_scopes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_user_scopes
    ADD CONSTRAINT sys_user_scopes_pkey PRIMARY KEY (id);


--
-- Name: sys_users sys_users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_users
    ADD CONSTRAINT sys_users_pkey PRIMARY KEY (id);


--
-- Name: training_assignments training_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.training_assignments
    ADD CONSTRAINT training_assignments_pkey PRIMARY KEY (id);


--
-- Name: app_notifications_dept_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX app_notifications_dept_idx ON public.app_notifications USING btree (dept);


--
-- Name: app_notifications_recipient_name_read_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX app_notifications_recipient_name_read_idx ON public.app_notifications USING btree (recipient_name, read);


--
-- Name: courseware_items_category_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX courseware_items_category_id_idx ON public.courseware_items USING btree (category_id);


--
-- Name: gantt_lanes_board_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX gantt_lanes_board_idx ON public.gantt_lanes USING btree (board);


--
-- Name: gantt_schedules_board_lane_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX gantt_schedules_board_lane_id_idx ON public.gantt_schedules USING btree (board, lane_id);


--
-- Name: gantt_schedules_store_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX gantt_schedules_store_id_idx ON public.gantt_schedules USING btree (store_id);


--
-- Name: kefu_store_filings_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX kefu_store_filings_status_idx ON public.kefu_store_filings USING btree (status);


--
-- Name: location_comments_review_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX location_comments_review_id_idx ON public.location_comments USING btree (review_id);


--
-- Name: location_reviews_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX location_reviews_status_idx ON public.location_reviews USING btree (status);


--
-- Name: patrol_reports_category_store_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX patrol_reports_category_store_id_idx ON public.patrol_reports USING btree (category, store_id);


--
-- Name: patrol_reports_inspector_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX patrol_reports_inspector_user_idx ON public.patrol_reports USING btree (inspector_user);


--
-- Name: pipeline_cases_deleted_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pipeline_cases_deleted_at_idx ON public.pipeline_cases USING btree (deleted_at);


--
-- Name: pipeline_cases_dept_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pipeline_cases_dept_idx ON public.pipeline_cases USING btree (dept);


--
-- Name: pipeline_cases_handoff_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pipeline_cases_handoff_status_idx ON public.pipeline_cases USING btree (handoff_status);


--
-- Name: store_staff_accounts_phone_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX store_staff_accounts_phone_key ON public.store_staff_accounts USING btree (phone);


--
-- Name: store_staff_accounts_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_staff_accounts_status_idx ON public.store_staff_accounts USING btree (status);


--
-- Name: store_staff_accounts_store_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_staff_accounts_store_id_idx ON public.store_staff_accounts USING btree (store_id);


--
-- Name: store_task_communications_task_record_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_task_communications_task_record_id_idx ON public.store_task_communications USING btree (task_record_id);


--
-- Name: store_task_records_store_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_task_records_store_id_idx ON public.store_task_records USING btree (store_id);


--
-- Name: store_task_records_store_id_task_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX store_task_records_store_id_task_id_key ON public.store_task_records USING btree (store_id, task_id);


--
-- Name: stores_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX stores_code_key ON public.stores USING btree (code);


--
-- Name: stores_deleted_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stores_deleted_at_idx ON public.stores USING btree (deleted_at);


--
-- Name: stores_dept_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stores_dept_idx ON public.stores USING btree (dept);


--
-- Name: stores_pinned_pinned_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stores_pinned_pinned_at_idx ON public.stores USING btree (pinned, pinned_at);


--
-- Name: stores_province_city_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stores_province_city_idx ON public.stores USING btree (province, city);


--
-- Name: stores_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stores_status_idx ON public.stores USING btree (status);


--
-- Name: sys_user_scopes_user_id_scope_type_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sys_user_scopes_user_id_scope_type_idx ON public.sys_user_scopes USING btree (user_id, scope_type);


--
-- Name: sys_user_scopes_user_id_scope_type_scope_key_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sys_user_scopes_user_id_scope_type_scope_key_key ON public.sys_user_scopes USING btree (user_id, scope_type, scope_key);


--
-- Name: sys_users_role_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sys_users_role_idx ON public.sys_users USING btree (role);


--
-- Name: sys_users_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sys_users_status_idx ON public.sys_users USING btree (status);


--
-- Name: sys_users_username_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sys_users_username_key ON public.sys_users USING btree (username);


--
-- Name: training_assignments_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX training_assignments_status_idx ON public.training_assignments USING btree (status);


--
-- Name: training_assignments_store_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX training_assignments_store_id_idx ON public.training_assignments USING btree (store_id);


--
-- Name: courseware_items courseware_items_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.courseware_items
    ADD CONSTRAINT courseware_items_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.course_categories(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: gantt_schedules gantt_schedules_lane_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gantt_schedules
    ADD CONSTRAINT gantt_schedules_lane_id_fkey FOREIGN KEY (lane_id) REFERENCES public.gantt_lanes(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: location_comments location_comments_review_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.location_comments
    ADD CONSTRAINT location_comments_review_id_fkey FOREIGN KEY (review_id) REFERENCES public.location_reviews(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: store_task_communications store_task_communications_task_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_task_communications
    ADD CONSTRAINT store_task_communications_task_record_id_fkey FOREIGN KEY (task_record_id) REFERENCES public.store_task_records(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: store_task_records store_task_records_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_task_records
    ADD CONSTRAINT store_task_records_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: sys_user_scopes sys_user_scopes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_user_scopes
    ADD CONSTRAINT sys_user_scopes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.sys_users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict OEYpIMkSFx3F15P3KKrfJHScgpTHGB6Cdx9qfuIjCZ0odivmEtTDBJH0nEfPHuj


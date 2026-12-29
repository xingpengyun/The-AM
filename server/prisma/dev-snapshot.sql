--
-- PostgreSQL database dump
--

\restrict DbBsIDECjHfVt9O7c202QqH6EQ6rfxd7H7b8jSl2i5Q7ChN2y9JczlrMBhla6kk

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
--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS '';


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
bonbon:patrol-checkins:v1	{"offline:st-my8h0zuy:admin":{"key":"offline:st-my8h0zuy:admin","category":"offline","storeId":"st-my8h0zuy","storeName":"南京新街口德基店","region":"江苏省 · 南京市","inspectorName":"邢鹏昀","inspectorUsername":"admin","status":"checked_in","checkInMode":"test_quick","checkedInAt":"2026-12-29 16:55:48","checkInAddress":"测试快速打卡"},"opening:st-my8h0zuy:admin":{"key":"opening:st-my8h0zuy:admin","category":"opening","storeId":"st-my8h0zuy","storeName":"南京新街口德基店","region":"江苏省 · 南京市","inspectorName":"邢鹏昀","inspectorUsername":"admin","status":"checked_in","checkInMode":"test_quick","checkedInAt":"2026-12-29 17:25:24","checkInAddress":"测试快速打卡"}}	2026-12-29 09:25:25.239
bonbon:patrol-config:v1	{"openingSections":{"day1_ops":[{"id":"d1-o1","title":"1. 门店环境与证照","defaultText":"门店环境与证照：试做物料到位、灯光/绿植/陈列调整、品牌形象合规；营业执照、卫生许可证、健康证齐备情况","requirePhoto":false,"photoCount":1},{"id":"d1-o2","title":"2. 物料与出品验收","defaultText":"物料与出品验收：开锅确认、全菜品试菜、操作与出品标准校正确认"},{"id":"d1-o3","title":"3. 备货标准检查","defaultText":"备货标准检查：米线/汤/牛肉等核心物料备货量与储存核查"},{"id":"d1-o4","title":"4. 线上菜单核对与基础答疑","defaultText":"线上菜单核对与基础答疑：核对线上菜单信息，讲解菜品特殊点（口味/忌口/做法差异），确保员工答得上顾客提问"},{"id":"d1-o5","title":"5. 设备与导航调试","defaultText":"设备与导航调试：新风/排风/空调/电磁炉调试与电压稳定；高德、腾讯/微信、百度导航定位开通情况"},{"id":"d1-o6","title":"6. 预估明日营业额","defaultText":"预估明日营业额：{turnover}（按商圈预估的开业首日目标，用于提前分配备料）"},{"id":"d1-o7","title":"7. 营运动线调整","defaultText":"营运动线调整：按图纸核查前厅/厨房运营动线，发现堵点现场调整（含出餐口、备餐区、传菜路径）"},{"id":"d1-o8","title":"8. 经营待解决事项","defaultText":"无","placeholder":"经营待解决事项（未完成项 + 到货/完成时间），无则填\\"无\\""}],"pre_basic":[{"id":"b1","title":"1. 公司配发物料、设备到货","defaultText":"公司配发物料、设备到货：核对数量与质量，签收单留存","requirePhoto":false,"photoCount":2},{"id":"b2","title":"2. 自采食材、厨杂工具","defaultText":"自采食材、厨杂工具：按清单自查有无缺漏，缺的今天补齐"},{"id":"b3","title":"3. 收银系统、叫号系统","defaultText":"收银系统、叫号系统：调试完成，小票打印与验券核销当场试一遍"},{"id":"b4","title":"4. 设备全功率试运行","defaultText":"设备全功率试运行：排查电压负荷，进行开锅操作并注意开锅隐患"},{"id":"b5","title":"5. 证照齐全","defaultText":"证照齐全：营业执照、食品经营许可证、全员健康证全部办理到位"},{"id":"b6","title":"6. 人员到位确认","defaultText":"人员到位确认：总部受训人员已在岗待命"},{"id":"b7","title":"7. 基础事项待到货/待办","defaultText":"无"}]},"offlineOpportunities":[{"id":"opp-c1","groupKey":"cost","group":"成本机会点","title":"人效","desc":"高峰时段人手堆在前厅、后厨单岗超负荷，人均出餐效率偏低；低峰期人员闲置"},{"id":"opp-c2","groupKey":"cost","group":"成本机会点","title":"租金坪效","desc":"单位面积营业额偏低，前厅可用面积未充分利用，坪效不达标"},{"id":"opp-c3","groupKey":"cost","group":"成本机会点","title":"能耗","desc":"空调/照明/排风全天候开启，燃气与电费偏高，无能耗台账"},{"id":"opp-c4","groupKey":"cost","group":"成本机会点","title":"食材成本率","desc":"食材成本率偏高，出成率低，边角料与损耗未统计"},{"id":"opp-c5","groupKey":"cost","group":"成本机会点","title":"物料损耗","desc":"一次性耗材、包材、小料浪费明显，领用无记录"},{"id":"opp-c6","groupKey":"cost","group":"成本机会点","title":"采购价格","desc":"部分食材采购价高于市场价，未做比价"},{"id":"opp-d1","groupKey":"decline","group":"环比下滑机会点","title":"营业额环比","desc":"营业额较上一周期下滑，未定位下滑来源（客流/客单/时段）"},{"id":"opp-d2","groupKey":"decline","group":"环比下滑机会点","title":"客流环比","desc":"进店客流下滑，周边商圈或竞品分流未跟踪"},{"id":"opp-d3","groupKey":"decline","group":"环比下滑机会点","title":"客单价环比","desc":"客单价下滑，套餐搭配与加购推荐未执行"},{"id":"opp-d4","groupKey":"decline","group":"环比下滑机会点","title":"复购/会员环比","desc":"老客复购下滑，无会员沉淀与回访动作"},{"id":"opp-d5","groupKey":"decline","group":"环比下滑机会点","title":"外卖单量环比","desc":"外卖单量下滑，评分或出餐时长影响曝光"},{"id":"opp-d6","groupKey":"decline","group":"环比下滑机会点","title":"时段环比","desc":"某时段（早餐/下午茶/夜宵）营业额明显下滑或空白"},{"id":"opp-s1","groupKey":"dish","group":"菜品售卖机会点","title":"爆品集中度","desc":"销量过度集中在少数菜品，其余菜品动销低、备料浪费"},{"id":"opp-s2","groupKey":"dish","group":"菜品售卖机会点","title":"滞销菜品","desc":"存在长期滞销菜品，占菜单位置且拉低出餐效率"},{"id":"opp-s3","groupKey":"dish","group":"菜品售卖机会点","title":"毛利结构","desc":"高毛利菜品推荐不足，整体毛利被低毛利菜品拉低"},{"id":"opp-s4","groupKey":"dish","group":"菜品售卖机会点","title":"套餐转化","desc":"套餐核销与转化偏低，顾客不清楚套餐内容"},{"id":"opp-s5","groupKey":"dish","group":"菜品售卖机会点","title":"新品上市","desc":"新品未上市或上市后无推广，顾客不知道"},{"id":"opp-s6","groupKey":"dish","group":"菜品售卖机会点","title":"沽清与缺货","desc":"高峰期出现沽清，影响顾客体验与营业额"},{"id":"opp-m1","groupKey":"marketing","group":"营销机会点","title":"线上平台运营","desc":"美团/抖音店铺信息不完整，图片老旧，活动未更新"},{"id":"opp-m2","groupKey":"marketing","group":"营销机会点","title":"团购与套餐","desc":"团购套餐结构不合理，核销低或亏损"},{"id":"opp-m3","groupKey":"marketing","group":"营销机会点","title":"评价与口碑","desc":"差评未及时回复，评分偏低影响进店转化"},{"id":"opp-m4","groupKey":"marketing","group":"营销机会点","title":"达人探店","desc":"本地达人未对接，缺乏本地曝光"},{"id":"opp-m5","groupKey":"marketing","group":"营销机会点","title":"私域社群","desc":"未建顾客社群，活动无法直达老客"},{"id":"opp-m6","groupKey":"marketing","group":"营销机会点","title":"门店活动","desc":"无常态化门店活动，缺乏到店理由"}],"offlineQscCategories":[{"key":"brand","label":"品牌形象"},{"key":"Q","label":"菜品制作标准"},{"key":"S","label":"服务规范"},{"key":"C","label":"卫生"},{"key":"cat-my8du0uk","label":"产品投量"},{"key":"cat-my8e0y0z","label":"设备工器具"},{"key":"cat-my8e12gg","label":"产品口感"},{"key":"cat-my8e1784","label":"产品呈现"}],"offlineSubCategories":{"storage":[{"key":"st-ambient","label":"常温存储"}],"food_safety":[{"key":"fs-material","label":"人员"},{"key":"cat-my8g09lx","label":"设备维护"},{"key":"cat-my8g0xyw","label":"原材料管理"},{"key":"cat-my8g2bz0","label":"化学品"},{"key":"cat-my8g30tn","label":"交叉污染"},{"key":"cat-my8g4d62","label":"虫害管理"},{"key":"cat-my8g5952","label":"消防"},{"key":"cat-my8g5mre","label":"效期执行"},{"key":"cat-my8g627v","label":"净水器"}],"redline":[{"key":"rl-food","label":"红线"}],"ledger":[{"key":"lg-license","label":"表格"}],"food_safety_risk":[{"key":"fsr-expiry","label":"效期与污染"},{"key":"fsr-env","label":"虫害与冷链"}]},"offlineQscItems":[{"id":"qsc-std-1","category":"brand","categoryLabel":"品牌形象","title":"招牌、品牌LOGO（含牌匾灯、LOGO灯）、广告宣传物料（电子屏/海报）","needPhoto":true,"requirePhoto":true,"photoCount":3,"allowNotApplicable":false,"severity":"一般","deadline":"48小时内","standard":"形象展示：招牌、品牌LOGO清洁明亮，无污渍、无褪色；无敏感字，宣传活动为当季最新活动。","scoreMode":"pass_fail","scoreOptions":[2,0],"rectifyHours":48},{"id":"qsc-std-2","category":"brand","categoryLabel":"品牌形象","title":"绿植","needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"allowNotApplicable":false,"severity":"一般","deadline":"48小时内","standard":"干净无污渍、油渍，无枯萎，绿植槽无杂物。","scoreMode":"pass_fail","rectifyHours":48},{"id":"qsc-std-3","category":"brand","categoryLabel":"品牌形象","title":"店内背景音乐（若有）","needPhoto":false,"requirePhoto":false,"photoCount":1,"scoreOptions":[1,0],"allowNotApplicable":true,"severity":"一般","deadline":"24小时内","standard":"店内背景音乐（若有）音量适中，风格契合品牌定位；播放门店正向积极音乐。","rectifyHours":24},{"id":"qsc-std-4","category":"brand","categoryLabel":"品牌形象","title":"桌椅摆放与餐桌整洁","needPhoto":true,"requirePhoto":true,"photoCount":1,"scoreOptions":[1,0],"allowNotApplicable":false,"severity":"一般","deadline":"48小时内","standard":"桌椅摆放规整，餐桌整洁无残留；检查桌椅无毛刺、无松动。"},{"id":"qsc-std-8","category":"Q","categoryLabel":"Q 品质","title":"牛肉解冻方式","needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"allowNotApplicable":false,"severity":"重要","deadline":"24小时内","standard":"到货牛肉冷藏冰箱化冻，严禁牛肉堆叠；禁止常温、冷水、热水、微波炉解冻。","rectifyHours":24},{"id":"qsc-std-32","category":"S","categoryLabel":"S 服务","title":"线上平台无服务差评","standard":"大众点评、抖音、美团外卖、淘宝闪购均无差评（近两周）。","needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"allowNotApplicable":false,"severity":"重要","deadline":"48小时内","scoreMode":"pass_fail","rectifyHours":48},{"id":"qsc-std-42","category":"C","categoryLabel":"C 卫生","title":"天花板","standard":"天花板保持干净整洁；灯光（吊灯、射灯）开启正常，亮度均匀。","needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[1,0],"allowNotApplicable":false,"severity":"重要","deadline":"48小时内","rectifyHours":48},{"id":"qsc-Q-1798529743473","category":"Q","categoryLabel":"菜品制作标准","title":"牛肉分装冷藏","standard":"分装牛肉覆盖保鲜膜放入冷藏备用（最长冷藏存放36小时），并贴效期贴。","severity":"重要","deadline":"24小时内","needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24},{"id":"qsc-cat-my8du0uk-1798531002940","category":"cat-my8du0uk","categoryLabel":"产品投量","title":"牛肉","standard":"抽检5份分装好的牛肉，确保每份符合标准克重（±1g）。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8du0uk-1798531016381","category":"cat-my8du0uk","categoryLabel":"产品投量","title":"米线","standard":"抽检5份分装好的米线，确保每份符合标准克重（±10g）。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8du0uk-1798531040778","category":"cat-my8du0uk","categoryLabel":"产品投量","title":"大炸会","standard":"抽检2份分装好的大炸会，确保每份主料符合标准产品克重（±5g）。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8du0uk-1798531052177","category":"cat-my8du0uk","categoryLabel":"产品投量","title":"薄荷洋芋","standard":"抽检2份分装好的薄荷洋芋，确保每份主料符合标准产品克重（±5g）。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8e12gg-1798531084487","category":"cat-my8e12gg","categoryLabel":"产品口感","title":"米线","standard":"口感爽滑、Q弹、不易断；饵丝筋道。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[1,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8e12gg-1798531092857","category":"cat-my8e12gg","categoryLabel":"产品口感","title":"小吃","standard":"产品切配符合标准，口味咸淡适中，产品操作规范。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[1,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8e12gg-1798531113924","category":"cat-my8e12gg","categoryLabel":"产品口感","title":"汤锅汤底调配","standard":"汤锅汤底调配标准（盐度1.38—1.43），以旭都盐度计读数为准。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8e12gg-1798531130622","category":"cat-my8e12gg","categoryLabel":"产品口感","title":"蔬菜","standard":"蔬菜需经过粗加工（去除根茎泥污、黄叶，禁止使用报纸包裹）后放置冰箱储存。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8e0y0z-1798531157089","category":"cat-my8e0y0z","categoryLabel":"设备工器具","title":"炸炉油温与出品用具","standard":"炸炉在餐期油温适中，炸油无杂质、颜色正常；出品餐具/用具数量准备充足。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8e0y0z-1798531167668","category":"cat-my8e0y0z","categoryLabel":"设备工器具","title":"收银系统不得沽清","standard":"门店销售菜品不可因前置备货不充足进行菜品沽清。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[1,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-S-1798531277501","category":"S","categoryLabel":"服务规范","title":"礼貌迎客","standard":"1. 手势指引扫码点单；2. 介绍菜品和优惠活动；3. 提示顾客茶水自取。","severity":"重要","deadline":"48小时内","rectifyHours":48,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[1,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-S-1798531290953","category":"S","categoryLabel":"服务规范","title":"线上平台手机号、地址核对","standard":"核查手机号是否为门店手机，地址是否为门店准确地址。","severity":"重要","deadline":"48小时内","rectifyHours":48,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-C-1798531358974","category":"C","categoryLabel":"卫生","title":"墙面、地面","standard":"1. 玻璃门/橱窗无指纹、无灰尘，门框、墙面（如仿竹编/木质装饰）擦拭干净；2. 地面（入口处）无杂物、无积水，地毯/地垫平整无褶皱；3. 地漏需配备地漏盖或地漏垫，水池需配备滤网。","severity":"重要","deadline":"48小时内","rectifyHours":48,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-C-1798531375798","category":"C","categoryLabel":"卫生","title":"台面、层架、橱柜（定位存放）","standard":"门店所有台面、层架物料按种类定位存放。","severity":"重要","deadline":"48小时内","rectifyHours":48,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-C-1798531390286","category":"C","categoryLabel":"卫生","title":"台面、层架、橱柜（清洁）","standard":"使用后立即清洁、放回指定位置，保持清洁。","severity":"重要","deadline":"48小时内","rectifyHours":48,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-C-1798531397666","category":"C","categoryLabel":"卫生","title":"排风口保持干净，无积垢","standard":"排风口不得出现明显油渍、污渍。","severity":"重要","deadline":"24小时内","rectifyHours":24,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[1,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-C-1798531423763","category":"C","categoryLabel":"卫生","title":"食品接触类设备及工器具","standard":"食品接触类设备及工器具保持表面干净整洁，无食物残渣及灰尘。","severity":"重要","deadline":"48小时内","rectifyHours":48,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-C-1798531434449","category":"C","categoryLabel":"卫生","title":"隔油池、排水沟清洁","standard":"隔油池、排水沟每日清洗，不得出现明显重污渍。","severity":"重要","deadline":"48小时内","rectifyHours":48,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8e1784-1798533662383","category":"cat-my8e1784","categoryLabel":"产品呈现","title":"米线出品","standard":"招牌生烫牛肉米线、小锅岗任选2款产品，核查是否符合出品标准。","severity":"重要","deadline":"48小时内","rectifyHours":48,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false},{"id":"qsc-cat-my8e1784-1798533677081","category":"cat-my8e1784","categoryLabel":"产品呈现","title":"小吃出品","standard":"大炸会、鸡枞菌香肠、牛小串任选2款，核查是否符合出品标准。","severity":"重要","deadline":"48小时内","rectifyHours":48,"needPhoto":true,"requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false}],"offlineSpecialDishes":[{"id":"sf-1","name":"薄荷炸排骨"},{"id":"sf-2","name":"版纳薄荷洋芋"},{"id":"sf-3","name":"鸡枞菌香肠"},{"id":"sf-4","name":"米线（口味未指明）"},{"id":"sf-5","name":"肉酱"},{"id":"sf-6","name":"柠檬蘸水"},{"id":"sf-7","name":"小酥肉"},{"id":"sf-8","name":"黄辣蘸"},{"id":"sf-9","name":"牛骨汤"},{"id":"sf-10","name":"生烫牛肉"}],"specialDishDispatch":{"dispatched":false,"targetStoreIds":[],"targetStoreNames":[]},"offlineFoodSafety":[{"id":"self-1798532449833","group":"着装及防护用品","title":"员工着装规范，未佩戴任何首饰，不留长指甲，工作服保持干净，头套、口罩、手套佩戴规范。","requirePhoto":true,"photoCount":3,"scoreOptions":[3,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"fs-material"},{"id":"self-1798532804192","group":"个人物品","title":"个人物品不得出现在后厨；员工餐需单独存放，并使用保鲜盒盛放。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"fs-material"},{"id":"self-1798532849574","group":"洗碗机与餐具消毒","title":"洗碗机设置正确、运转正常，餐具按标准要求清洗消毒。","requirePhoto":true,"photoCount":3,"scoreOptions":[3,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g09lx"},{"id":"self-1798532880201","group":"先进先出与加膜加盖","title":"所有原料须做好先进先出及防护（加膜加盖），冰箱物料随手做好覆盖并张贴效期贴。","requirePhoto":true,"photoCount":3,"scoreOptions":[3,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g0xyw"},{"id":"self-1798532898863","group":"临期物料优先使用","title":"所有临期物料单独放置，第一时间使用，并张贴效期贴。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g0xyw"},{"id":"self-1798532912582","group":"原料离地放置","title":"所有原料离地放置，不得落地摆放，离墙离地10cm。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g0xyw"},{"id":"self-1798532947546","group":"储存及配置","title":"化学物品单独存放并正确使用，标签信息完整；消毒水正确配制并定期更换，盛器必须单独使用消毒桶，并张贴效期贴。","requirePhoto":true,"photoCount":3,"scoreOptions":[3,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g2bz0"},{"id":"self-1798532968630","group":"操作过程与纸箱泡沫","title":"食品操作过程中无交叉污染现象；纸箱、泡沫不得出现在后厨及冰箱。","requirePhoto":true,"photoCount":3,"scoreOptions":[3,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g30tn"},{"id":"self-1798532974219","group":"刀具砧板与工器具","title":"刀具、砧板区分使用；工器具（如刀具、剪刀、计量勺等）保持干净。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g30tn"},{"id":"self-1798532982161","group":"食材与设备、工器具混放","title":"食材与电源线、电池等不得混放，食材不得与清洁用品混放。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g30tn"},{"id":"self-1798533030918","group":"设备与第三方消杀","title":"虫害控制设备（如灭蝇灯、风幕机）运转正常并定期维护（及时更换粘蝇纸）；门店定期由第三方开展消杀服务并留存消杀记录。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g4d62"},{"id":"self-1798533047095","group":"垃圾桶加盖","title":"垃圾桶保持加盖状态，远离加工区域，做到干湿分离。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g4d62"},{"id":"self-1798533069521","group":"灭火器与灭火毯","title":"灭火器指针显示正常，灭火毯正确存放悬挂、旁侧不得堆放物品，且均在有效期内；疏散通道、安全出口保持畅通，不得堵塞、上锁或堆放杂物。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g5952"},{"id":"self-1798533089082","group":"效期贴是否执行","title":"门店所有物料（含预包装食材、二次效期食材、开封/分装物料、半成品、酱料等）均须执行效期贴；效期贴标注品名及实际到期日，与物料真实效期一致，随物料存放位置同步张贴，并遵守先进先出。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g5mre"},{"id":"self-1798533110880","group":"净水器滤芯更换","title":"净水器滤芯按期更换，并张贴效期贴。","requirePhoto":true,"photoCount":3,"scoreOptions":[3,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"subCategory":"cat-my8g627v"}],"offlineRedline":[{"id":"rl-4","group":"门店证照","title":"门店证照无过期，且在许可范围内营业。","requirePhoto":true,"photoCount":3,"scoreOptions":[0],"allowNotApplicable":false,"rectifyHours":0,"rectifyPhotoGuide":"拍摄有效证照正本照片"},{"id":"self-1798533412921","group":"健康证","title":"门店全员必须持有有效健康证（建议老证到期前一周办理好新证）。","requirePhoto":true,"photoCount":3,"scoreOptions":[0],"allowNotApplicable":false,"rectifyHours":0,"rectifyPhotoGuide":"拍摄全员有效健康证照片","subCategory":"rl-food"},{"id":"self-1798533428841","group":"食材过期、变质","title":"食品：预包装食材、二次效期食材不可过期使用；门店食材不可变质，使用的蔬菜新鲜未变质。","requirePhoto":true,"photoCount":3,"scoreOptions":[0],"allowNotApplicable":false,"rectifyHours":0,"rectifyPhotoGuide":"拍摄生产日期及效期贴照片","subCategory":"rl-food"},{"id":"self-1798533445184","group":"交叉污染","title":"（1）严禁使用虫害污染后的食材（含包材、餐具）及掉落地面后的裸露食材；（2）严禁化学品污染（1. 禁止私自购买使用杀虫剂或灭鼠药；2. 清洗食材时保持水池卫生，不得出现洗涤液）。","requirePhoto":true,"photoCount":3,"scoreOptions":[0],"allowNotApplicable":false,"rectifyHours":0,"rectifyPhotoGuide":"拍摄化学品及包材存放区照片","subCategory":"rl-food"},{"id":"self-1798533459092","group":"三无原料","title":"门店不得出现无标签（品名、生产日期、保质期）等三无原料。","requirePhoto":true,"photoCount":3,"scoreOptions":[0],"allowNotApplicable":false,"rectifyHours":0,"rectifyPhotoGuide":"拍摄规范拆封及完整标签照片","subCategory":"rl-food"},{"id":"self-1798533470006","group":"所有原料需按标准解冻，且解冻后不可复冻","title":"（1）解冻方式仅限冷藏解冻；（2）解冻后的食材不可复冻。","requirePhoto":true,"photoCount":3,"scoreOptions":[0],"allowNotApplicable":false,"rectifyHours":0,"rectifyPhotoGuide":"拍摄冷藏解冻冰箱内部照片","subCategory":"rl-food"},{"id":"self-1798533479757","group":"线上评价","title":"线上平台（大众点评、抖音、美团外卖、淘宝闪购）出品无食安问题（近2周）。","requirePhoto":true,"photoCount":3,"scoreOptions":[0],"allowNotApplicable":false,"rectifyHours":0,"rectifyPhotoGuide":"拍摄线上平台评价页面截图","subCategory":"rl-food"},{"id":"self-1798533496587","group":"人员","title":"手部有伤口不可直接接触食材（轻微伤口戴上两层手套可正常操作）。","requirePhoto":false,"photoCount":1,"scoreOptions":[0],"allowNotApplicable":false,"rectifyHours":24,"subCategory":"rl-food"},{"id":"self-1798533517232","group":"食材、包材自采","title":"不得采购公司订货系统以外的食材、包材。","requirePhoto":true,"photoCount":3,"scoreOptions":[0],"allowNotApplicable":false,"rectifyHours":24,"rectifyPhotoGuide":"拍摄牛肉及包材外包装/订货凭证照片","subCategory":"rl-food"},{"id":"self-1798533539517","group":"监控设备保持开启状态且正常工作","title":"监控设备24小时保持开启状态，非人为原因（如设备损坏、停电）导致中断须当日报备；监控角度必须覆盖全岗位，不得擅自调整或遮挡（如需调整须提前报备审批）。","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24,"rectifyPhotoGuide":"拍摄监控画面全岗位覆盖照片","subCategory":"rl-food"}],"offlineStorage":[{"id":"st-10","group":"分区明确","title":"分区明确：按物料类别划分区域（调味品区、干货区、酱料区、清洁用品区、备用耗材区等），同类物品集中存放，避免混放。","requirePhoto":true,"photoCount":3,"scoreOptions":[1,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24},{"id":"self-1798531564098","group":"标签可视","title":"标签可视、一目了然：每层货架前端或侧面张贴分类标签，字体清晰、防水耐油；透明收纳箱外贴标签，注明内容物及保质期（如“蒜油 - 2027.06.01”）。","requirePhoto":true,"photoCount":3,"scoreOptions":[3,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24},{"id":"self-1798531592313","group":"酱料桶复用","title":"酱料桶使用完毕储存其他物品时，需去除原标签并张贴对应储存物品标签（例：泡莲花白空桶装废油，先撕掉莲花白标签，再重新粘贴“废油回收桶”字样）。","requirePhoto":true,"photoCount":1,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24}],"offlineLedger":[{"id":"lg-3","group":"表格","title":"店面台账按期填写（进货台账、晨检表、器具消毒表、废弃物处置台账、废油回收台账、健康证统计表、排班表、滤芯更换记录表）。","requirePhoto":true,"photoCount":3,"scoreOptions":[3,0],"scoreMode":"pass_fail","allowNotApplicable":true,"rectifyHours":48}],"offlineFoodSafetyRisk":[{"id":"fsr-1","group":"分区隔离（上熟下生）","title":"分区隔离（防污染），上熟下生：熟食、即食品放上层，生肉、水产放下层或底层，防止血水滴落污染；怕串味的放门侧，不要放在冷气直吹处。","requirePhoto":true,"photoCount":3,"scoreOptions":[3,0],"allowNotApplicable":false,"rectifyHours":24},{"id":"fsr-2","group":"密封贴标（防变质）","title":"必须封口：所有食材必须加盖、覆膜或用密封盒装好，禁止裸露；先进先出：盒外张贴标签（品名+日期），先产先用。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"scoreMode":"pass_fail","allowNotApplicable":false,"rectifyHours":24},{"id":"fsr-3","group":"温度及除霜","title":"冷藏0—4℃，冷冻-18℃以下；冰箱内壁无积霜。","requirePhoto":true,"photoCount":3,"scoreOptions":[2,0],"allowNotApplicable":false,"rectifyHours":24}],"offlineChecklist":[{"id":"off-q1","group":"Q 品质","title":"核心产品配方、克重与出品温度达标"},{"id":"off-q2","group":"Q 品质","title":"食材效期标签完整，无过期临期原料"},{"id":"off-s1","group":"S 服务","title":"迎宾话术、仪容仪表与出餐动线规范"},{"id":"off-s2","group":"S 服务","title":"客诉响应及时，高峰叫号衔接顺畅"},{"id":"off-c1","group":"C 清洁","title":"操作台、设备内外与地面整洁无积水"},{"id":"off-c2","group":"C 清洁","title":"后厨垃圾加盖清理，防虫防鼠到位"}],"onlineChecklist":[{"id":"on-1","group":"明厨监控","title":"后厨操作规范，员工按要求佩戴帽罩工服"},{"id":"on-2","group":"明厨监控","title":"出餐台与操作区整洁有序，无杂物堆放"},{"id":"on-3","group":"线上评价","title":"近 7 日外卖/团购差评已全部回复并跟进"},{"id":"on-4","group":"平台运营","title":"门店营业状态、活动配置与餐品图正常"},{"id":"on-5","group":"食安预警","title":"证照公示清晰，无健康证临期未更新提醒"}],"selfCheckChecklist":[{"id":"self-1798538033200","group":"着装及防护用品","title":"员工拍照：着装规范，未佩戴任何首饰，不留长指甲、工作服保持干净，员工头套、口罩、手套佩戴规范","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-open-fs-base"},{"id":"self-1798538062313","group":"效期贴是否执行","title":"冰箱内部所有物料效期拍照","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-food_safety-my8j4bpf"},{"id":"self-1798538100946","group":"表格","title":"所有店面台账按期填写拍照","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-open-rl-base"},{"id":"self-1798537757040","group":"炸炉油温与出品用具","title":"炸炉拍照：在餐期油温适中，炸油无杂质，颜色正常","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8ixpvm"},{"id":"self-1798537808437","group":"收银台","title":"收银台拍照：整齐摆放、无污渍","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8iytwf"},{"id":"self-1798537836156","group":"收银台台面、层架、橱柜（清洁）","title":"层架拍照：使用后立即清洁、放回指定位置，保持清洁。","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8iytwf"},{"id":"self-1798537928575","group":"食品接触类设备及工器具","title":"工器具（案板菜刀、剪刀，小锅）保持表面干净整洁，无食物残渣及灰尘","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8iytwf"},{"id":"self-1798537939268","group":"隔油池清洁","title":"隔油池、排水沟拍照：每日清洗不得出现明显重污渍","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8iytwf"},{"id":"self-1798537975540","group":"温度达标","title":"冰箱拍照：冷藏0-4℃，冷冻-18℃以下。","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8ixpvm"},{"id":"self-1798538001119","group":"分区明确，生熟严格分离","title":"冰箱内部拍照：分区明确，生熟严格分离​","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8j3060"}],"selfCheckOpenChecklist":[{"id":"self-1798538033200","group":"着装及防护用品","title":"员工拍照：着装规范，未佩戴任何首饰，不留长指甲、工作服保持干净，员工头套、口罩、手套佩戴规范","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-open-fs-base"},{"id":"self-1798538062313","group":"效期贴是否执行","title":"冰箱内部所有物料效期拍照","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-food_safety-my8j4bpf"},{"id":"self-1798538100946","group":"表格","title":"所有店面台账按期填写拍照","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-open-rl-base"},{"id":"self-1798537757040","group":"炸炉油温与出品用具","title":"炸炉拍照：在餐期油温适中，炸油无杂质，颜色正常","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8ixpvm"},{"id":"self-1798537808437","group":"收银台","title":"收银台拍照：整齐摆放、无污渍","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8iytwf"},{"id":"self-1798537836156","group":"收银台台面、层架、橱柜（清洁）","title":"层架拍照：使用后立即清洁、放回指定位置，保持清洁。","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8iytwf"},{"id":"self-1798537928575","group":"食品接触类设备及工器具","title":"工器具（案板菜刀、剪刀，小锅）保持表面干净整洁，无食物残渣及灰尘","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8iytwf"},{"id":"self-1798537939268","group":"隔油池清洁","title":"隔油池、排水沟拍照：每日清洗不得出现明显重污渍","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8iytwf"},{"id":"self-1798537975540","group":"温度达标","title":"冰箱拍照：冷藏0-4℃，冷冻-18℃以下。","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8ixpvm"},{"id":"self-1798538001119","group":"分区明确，生熟严格分离","title":"冰箱内部拍照：分区明确，生熟严格分离​","requirePhoto":true,"photoCount":3,"scoreOptions":[0,0],"scoreMode":"pass_fail","allowNotApplicable":false,"subCategory":"sc-self_open-qsc-my8j3060"}],"selfCheckCloseChecklist":[{"id":"self-close-1","group":"食材封存","title":"剩余食材按标准分类加盖封存、张贴效期并归位冷藏"},{"id":"self-close-2","group":"后厨清洁","title":"操作台、灶具、滤网、地沟及地面彻底刷洗无油污残留"},{"id":"self-close-3","group":"器具消毒","title":"餐具、刀具、砧板清洗消毒归位，垃圾清运并更换垃圾袋"},{"id":"self-close-4","group":"水电安全","title":"燃气总阀、非必开电源及空调照明全部关闭确认"},{"id":"self-close-5","group":"门窗收银","title":"收银日结对账完成，门窗锁闭与消防通道检查无异常"}],"selfCheckSubCategories":{"self_open":{"qsc":[{"key":"sc-open-qsc-base","label":"调味配料"},{"key":"sc-self_open-qsc-my8ixpvm","label":"设备工器具"},{"key":"sc-self_open-qsc-my8iytwf","label":"卫生"},{"key":"sc-self_open-qsc-my8j3060","label":"冷冻储存"}],"food_safety":[{"key":"sc-open-fs-base","label":"人员"},{"key":"sc-self_open-food_safety-my8j4bpf","label":"效期执行"}],"redline":[{"key":"sc-open-rl-base","label":"台账"},{"key":"sc-self_open-redline-my8j53lj","label":"虫害管理"}]},"self_close":{"qsc":[{"key":"sc-weekly-base","label":"常规周清"}],"food_safety":[{"key":"sc-close-fs-base","label":"常规项"}],"redline":[{"key":"sc-close-rl-base","label":"常规项"}]}},"rules":{"defaultCheckInRadiusMeters":500,"passingScore":80,"selfCheckCycleDays":6,"requireWatermarkPhoto":true,"allowBypassApply":true,"guideNotice":"现场巡检需先完成定位打卡或免定位审批，异常项请补充现场说明与整改建议。"},"updatedAt":"2026-12-29 17:55"}	2026-12-29 09:55:39.893
bonbon.location-reviews.v1	[{"mallName":"上海七宝领展广场","address":"上海市闵行区漕宝路3366号","province":"上海市","city":"上海市","lng":121.350371,"lat":31.154653,"submitter":"邢鹏昀","supervisor":"赵萌","id":"loc-1798517453809-rhof","status":"reviewed","comments":[{"author":"赵萌","roleLabel":"区域督导","content":"这个地址不行","id":"cmt-1798521007430-9zlr","createdAt":"2026-12-29T05:10:07.430Z"},{"author":"李永波","roleLabel":"招商中心","content":"那附近呢","id":"cmt-1798521477385-4o8v","createdAt":"2026-12-29T05:17:57.385Z"}],"createdAt":"2026-12-29T04:10:53.809Z","updatedAt":"2026-12-29T05:17:57.385Z"}]	2026-12-29 05:17:57.895
bonbon.last-route	/dept/kefu?stage=tab1	2026-12-29 10:01:50.467
bonbon:topbar-patrol-notice-read:v1	[]	2026-12-29 03:34:47.101
bonbon:learner-checked-days:v3:15514141616	[]	2026-12-29 05:52:52.801
bonbon:learner-checked-days:v3:13679198788	[]	2026-12-29 05:54:15.312
bonbon.notifications.v1	[{"id":"ntf-1798534538891-oza44","recipientName":"赵萌","kind":"store_assigned","targetPath":"/stores?editStore=st-my8h0zuy&focus=general","caseId":"st-my8h0zuy","customerTitle":"南京新街口德基店","note":"新门店「南京新街口德基店」（江苏省 · 南京市）已按地区分配给您，请查收跟进","assignedBy":"邢鹏昀","dept":"quyu","createdAt":"2026-12-29T08:55:38.891Z","read":false},{"id":"ntf-1798523017649-c2i5u","recipientName":"客服部","kind":"kefu_handoff","targetRole":"kefu_team","targetPath":"/dept/kefu?stage=tab1","caseId":"kefu-case-1798522638617-se6d","customerTitle":"苏晚晴52","note":"招商中心已审核移交 · 四川省 / 成都市，请建服务群对接","assignedBy":"李永波","dept":"kefu","createdAt":"2026-12-29T05:43:37.649Z","read":false},{"id":"ntf-1798522646228-wemn0","recipientName":"招商领导","kind":"handover_review","targetRole":"zhaoshang_leader","targetPath":"/dept/zhaoshang?stage=tab2","caseId":"case-1798522638617-se6d","customerTitle":"苏晚晴52","note":"邢鹏昀 提交了签约移交表，请审核并移交客服","assignedBy":"邢鹏昀","dept":"zhaoshang","createdAt":"2026-12-29T05:37:26.228Z","read":true,"processedAt":"2026-12-29T05:43:30.795Z"},{"id":"ntf-1798521477385-3pjbo","recipientName":"邢鹏昀","kind":"lead_assign","targetPath":"/dept/zhaoshang?stage=tab1&locationId=loc-1798517453809-rhof","caseId":"loc-1798517453809-rhof","customerTitle":"上海七宝领展广场","note":"李永波（招商中心）对点位留言：那附近呢","assignedBy":"李永波","dept":"zhaoshang","createdAt":"2026-12-29T05:17:57.385Z","read":true,"processedAt":"2026-12-29T05:22:28.253Z"},{"id":"ntf-1798517453810-k3aul","recipientName":"赵萌","kind":"lead_assign","targetPath":"/dept/quyu?locationId=loc-1798517453809-rhof","caseId":"loc-1798517453809-rhof","customerTitle":"上海七宝领展广场","note":"邢鹏昀推荐上海市点位「上海七宝领展广场」，请查看位置并回复","assignedBy":"邢鹏昀","dept":"quyu","createdAt":"2026-12-29T04:10:53.810Z","read":true},{"id":"ntf-1798517175617-w3ujx","recipientName":"赵萌","kind":"lead_assign","targetPath":"/dept/quyu?locationId=loc-1798517175617-puvu","caseId":"loc-1798517175617-puvu","customerTitle":"上海万科","note":"邢鹏昀推荐上海市点位「上海万科」，请查看位置并回复","assignedBy":"邢鹏昀","dept":"quyu","createdAt":"2026-12-29T04:06:15.617Z","read":true}]	2026-12-29 08:55:39.403
bonbon:quyu-supervisors:v2	[{"id":"sup-admin-admin","name":"邢鹏昀","capacity":5,"tone":"violet","managerName":"系统管理员","supervisorUsername":"admin"},{"id":"sup-15862590134","name":"杨显林","capacity":2,"tone":"emerald","managerName":"杨显林","supervisorUsername":"15862590134"},{"id":"sup-13679198788","name":"赵萌","capacity":2,"tone":"amber","managerName":"赵萌","supervisorUsername":"13679198788"},{"id":"sup-13968680905","name":"苏仕军","capacity":2,"tone":"sky","managerName":"赵萌","supervisorUsername":"13968680905"}]	2026-12-29 05:48:07.94
bonbon:patrol-visits:v1	[{"category":"opening","storeId":"st-my8h0zuy","storeName":"南京新街口德基店","region":"江苏省 · 南京市","inspectorName":"邢鹏昀","inspectorUsername":"admin","mode":"test_quick","checkInAt":"2026-12-29 17:25:24","checkInAddress":"测试快速打卡","id":"visit-1798536324724-5dt9"},{"category":"offline","storeId":"st-my8h0zuy","storeName":"南京新街口德基店","region":"江苏省 · 南京市","inspectorName":"邢鹏昀","inspectorUsername":"admin","mode":"test_quick","checkInAt":"2026-12-29 16:55:48","checkInAddress":"测试快速打卡","id":"visit-1798534548975-62aa"}]	2026-12-29 09:25:25.239
bonbon.accounts.v1	[{"username":"admin","displayName":"邢鹏昀","role":"admin","salt":"GVJ2YXKSE0vWb06Rsqla8Q==","hash":"FYxiyRkwFPInXp63tXOZr99fLYUbckc6Eni7SwDm0Dk=","iterations":150000,"permission":"active","createdAt":"2026-12-29T04:37:05.497Z","updatedAt":"2026-12-29T04:37:05.497Z"},{"username":"13679198788","displayName":"赵萌","role":"region_admin","salt":"+ML0Vi65/NyKwpZgEXfy6w==","hash":"GF7fEA43HdYPGaNFLL2fzp9TRLxCGFiTg2EfTnd8gNg=","iterations":150000,"phone":"13679198788","department":"quyu","gender":"female","permission":"active","departments":["quyu"],"quyuRole":"regional_manager","managedProvinces":["上海市","江苏省","浙江省","安徽省","福建省","江西省","山东省","台湾省"],"createdAt":"2026-12-29T03:47:10.803Z","updatedAt":"2026-12-29T04:08:20.504Z"},{"username":"13968680905","displayName":"苏仕军","role":"staff","salt":"SPpToFs1zJCsEFqao3Is+w==","hash":"1S/EGcGmNRhG4zeY9HlTCxbdkl0xFtrgiFr61tiQLvo=","iterations":150000,"phone":"13968680905","department":"quyu","gender":"male","permission":"active","departments":["quyu"],"taskIds":["quyu:s5:1","quyu:s5:3","quyu:s5:5"],"quyuRole":"supervisor","managedProvinces":["上海市","江苏省","浙江省","安徽省","福建省","江西省","山东省","台湾省"],"createdAt":"2026-12-29T03:49:42.435Z","updatedAt":"2026-12-29T03:53:08.105Z"},{"username":"15862590134","displayName":"杨显林","role":"region_admin","salt":"CdIwhxHcsev2GG4yyVeymQ==","hash":"jCYaYHqit6e+3YRm2/Zfsdvj/fezLwljzbKeRP0vjt8=","iterations":150000,"phone":"15862590134","department":"quyu","gender":"male","permission":"active","departments":["quyu"],"quyuRole":"regional_manager","managedProvinces":["陕西省","甘肃省","青海省","宁夏回族自治区","新疆维吾尔自治区"],"createdAt":"2026-12-29T03:51:00.170Z","updatedAt":"2026-12-29T04:06:55.807Z"},{"username":"13022117191","displayName":"李永波","role":"dept_admin","salt":"0a9Ue7wK/pSL0NTHxeu6aA==","hash":"4eGegyCkNBr8asb6/qEOSoQupWNYKaXANoj7eTSK2C4=","iterations":150000,"phone":"13022117191","department":"zhaoshang","gender":"male","permission":"active","departments":["zhaoshang"],"createdAt":"2026-12-29T03:55:37.503Z","updatedAt":"2026-12-29T05:43:19.110Z","modules":[]},{"username":"15514141616","displayName":"小邢","role":"staff","salt":"kFTV1izKV+2/iUwajnGrAg==","hash":"it73N3+mNHZ3CuHQTl5ouCXfreph7SQkjpYNHUQGR0g=","iterations":150000,"phone":"15514141616","department":"kefu","gender":"male","permission":"active","departments":["kefu"],"taskIds":["kefu:s5:2","kefu:s5:shoupi","kefu:s5:jiandang","kefu:s5:daohuo","kefu:s5:fahuo","kefu:s5:guanggao","kefu:s5:kaiye","kefu:s10:N-15","kefu:s10:N-23"],"createdAt":"2026-12-29T05:44:35.940Z","updatedAt":"2026-12-29T05:53:13.878Z","modules":["training"]}]	2026-12-29 05:53:14.397
bonbon:patrol-mail-state:v1	{"processedAt":{},"deletedIds":[]}	2026-12-29 05:16:25.429
bonbon:learner-checked-days:v3:admin	[]	2026-12-29 09:16:33.78
bonbon:customer-cases:kefu	[{"id":"kefu-case-1798522638617-se6d","dept":"kefu","title":"苏晚晴52","currentTaskId":"kefu:s5:2","steps":{"zhaoshang:s4:L9a":{"a":"苏晚晴52","b":"单店 · 四川省 / 成都市 · 成都万象城","c":"签约 5万 / 保证金 1万","note":"测试一键生成签约移交单","extra":{"customerName":"苏晚晴52","signDate":"2026-12-29","contact":"13836523652","signLevel":"单店","signRegion":"四川省 / 成都市","signMall":"成都万象城","email":"test3652@bonbon.cn","coopTerm":"2026-12-29 ~ 2029-12-29","managementFee":"30","contractAmount":"5","deposit":"1","trainingDeposit":"0.5","hasIntendedStore":"有","designBy":"公司设计","storeAddress":"成华区双庆路8号B1层连廊口","storeArea":"72","rent":"1.2","bizCircleLevel":"A级","bizCircleType":"商场店","promoWillingness":"配合","experience":"有","budget":"50万","partnerContact":"无","storeManager":"苏晚晴","customerAge":"32","customerConcerns":"希望尽快出图并安排首批发货","remark":"测试一键生成签约移交单","deliveryInfo":"四川省 / 成都市 成华区双庆路8号B1层连廊口","bizManager":"邢鹏昀"},"updatedAt":"2026-12-29T05:37:18.616Z"}},"createdAt":"2026-12-29T05:37:18.616Z","updatedAt":"2026-12-29T05:43:37.648Z","handoffStatus":"handed_over_kefu","submittedBy":"邢鹏昀","handedOverAt":"2026-12-29T05:43:37.648Z","handoffFrom":"zhaoshang"}]	2026-12-29 05:43:38.238
bonbon:quyu-supervisor-gantt:v1	[{"storeId":"st-my8h0zuy","storeName":"南京新街口德基店","trainingStoreId":"sup-admin-admin","title":"南京新街口德基店","description":"","startDate":"2027-01-21","endDate":"2027-01-23","tags":[],"assignees":["赵萌","周明"],"taskKind":"opening","id":"qy-1798535388131-xvod"}]	2026-12-29 09:09:48.649
bonbon:customer-cases:zhaoshang	[{"id":"case-1798522638617-se6d","dept":"zhaoshang","title":"苏晚晴52","assignee":"邢鹏昀","currentTaskId":"zhaoshang:s4:L9a","steps":{"zhaoshang:s4:L9a":{"a":"苏晚晴52","b":"单店 · 四川省 / 成都市 · 成都万象城","c":"签约 5万 / 保证金 1万","note":"测试一键生成签约移交单","extra":{"customerName":"苏晚晴52","signDate":"2026-12-29","contact":"13836523652","signLevel":"单店","signRegion":"四川省 / 成都市","signMall":"成都万象城","email":"test3652@bonbon.cn","coopTerm":"2026-12-29 ~ 2029-12-29","managementFee":"30","contractAmount":"5","deposit":"1","trainingDeposit":"0.5","hasIntendedStore":"有","designBy":"公司设计","storeAddress":"成华区双庆路8号B1层连廊口","storeArea":"72","rent":"1.2","bizCircleLevel":"A级","bizCircleType":"商场店","promoWillingness":"配合","experience":"有","budget":"50万","partnerContact":"无","storeManager":"苏晚晴","customerAge":"32","customerConcerns":"希望尽快出图并安排首批发货","remark":"测试一键生成签约移交单","deliveryInfo":"四川省 / 成都市 成华区双庆路8号B1层连廊口","bizManager":"邢鹏昀"},"updatedAt":"2026-12-29T05:37:18.616Z"}},"createdAt":"2026-12-29T05:37:18.616Z","updatedAt":"2026-12-29T05:43:37.648Z","handoffStatus":"handed_over_kefu","submittedBy":"邢鹏昀","handedOverAt":"2026-12-29T05:43:37.648Z"}]	2026-12-29 05:43:38.238
bonbon:stores-directory:v2	[{"rent":"1.8万/月","email":"store5514@bonbon.cn","remark":"测试一键生成门店","deposit":"3万","cityTier":"新一线","coopTerm":"3年","signDate":"2026-12-29","storeArea":"68㎡","bizManager":"王晨","menuPricing":"新一线","bizCircleType":"核心商业综合体","checkInRadius":1000,"managementFee":"3%","contractAmount":"12.8万","cooperationMode":"单店","marketingActivity":"开业满 38 减 8 + 收藏打卡赠饮","id":"st-my8h0zuy","name":"南京新街口德基店","status":"筹备中","dept":"zhaoshang","currentStage":"s1","province":"江苏省","city":"南京市","district":"","address":"玄武区中山路 18 号负一层","warehouse":"上海仓","regionalManager":"赵萌","franchiseeName":"周明轩","phone":"13887105514","openedAt":"2027-01-21","pinned":false,"createdAt":"2026-12-29T08:55:38.923Z","updatedAt":"2026-12-29T08:55:38.923Z"}]	2026-12-29 10:01:49.14
\.


--
-- Data for Name: app_notifications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.app_notifications (id, recipient_name, kind, target_role, target_path, case_id, customer_title, note, assigned_by, dept, read, created_at) FROM stdin;
\.


--
-- Data for Name: course_categories; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.course_categories (id, name, tone, sort_order, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: courseware_items; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.courseware_items (id, category_id, title, type, media_url, poster_url, duration_sec, extra_json, sort_order, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: gantt_lanes; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.gantt_lanes (id, board, name, capacity, tone, manager_name, supervisor_username, sort_order, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: gantt_schedules; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.gantt_schedules (id, board, lane_id, store_id, store_name, title, description, start_date, end_date, tone, task_kind, assignees_json, completed, locked, assessment_json, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: kefu_milestone_rules; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.kefu_milestone_rules (id, rules_json, updated_at) FROM stdin;
\.


--
-- Data for Name: kefu_store_filings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.kefu_store_filings (store_id, store_name, status, data_json, submitted_by, submitted_at, updated_at) FROM stdin;
\.


--
-- Data for Name: kefu_store_tasks; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.kefu_store_tasks (store_id, store_name, tasks_json, note, updated_by, updated_at) FROM stdin;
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
\.


--
-- Data for Name: patrol_reports; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.patrol_reports (id, category, store_id, store_name, inspector_name, inspector_user, score, status, summary, payload_json, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: pipeline_cases; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.pipeline_cases (id, dept, title, assignee, handoff_status, submitted_by, reject_reason, handed_over_at, handoff_from, current_task_id, steps_json, created_at, updated_at, deleted_at) FROM stdin;
\.


--
-- Data for Name: store_staff_accounts; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.store_staff_accounts (id, store_id, store_name, region, name, phone, role, status, can_view_sop, created_by, created_at, updated_at) FROM stdin;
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
\.


--
-- Data for Name: stores; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.stores (id, code, name, status, dept, current_stage, province, city, district, address, warehouse, regional_manager, franchisee_name, phone, opened_at, source_case_id, pinned, pinned_at, extra_json, created_at, updated_at, deleted_at) FROM stdin;
st-my8h0zuy	\N	南京新街口德基店	筹备中	zhaoshang	s1	江苏省	南京市		玄武区中山路 18 号负一层	上海仓	赵萌	周明轩	13887105514	2027-01-21	\N	f	\N	{"rent": "1.8万/月", "email": "store5514@bonbon.cn", "remark": "测试一键生成门店", "deposit": "3万", "cityTier": "新一线", "coopTerm": "3年", "signDate": "2026-12-29", "storeArea": "68㎡", "bizManager": "王晨", "menuPricing": "新一线", "bizCircleType": "核心商业综合体", "checkInRadius": 1000, "managementFee": "3%", "contractAmount": "12.8万", "cooperationMode": "单店", "marketingActivity": "开业满 38 减 8 + 收藏打卡赠饮"}	2026-12-29 08:55:38.923	2026-12-29 08:55:38.923	\N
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
cmy860b4p0001x63s0kafqjuu	cmy860b3u0000x63sjdvorw2o	dept	quyu	2026-12-29 03:47:11.065
cmy8a7b8e0001x6wwfhcmpc63	cmy8a7b7g0000x6wwlleo5o4v	dept	kefu	2026-12-29 05:44:36.254
cmy863k5u0003x63sgylb708d	cmy863k530002x63soia097kd	dept	quyu	2026-12-29 03:49:42.738
cmy86582k0005x63sxnqwooob	cmy8658250004x63s6eutbsir	dept	quyu	2026-12-29 03:51:00.38
cmy86b62q0007x63s7qenerb5	cmy86b6290006x63siu9xfhef	dept	zhaoshang	2026-12-29 03:55:37.73
cmy82a4cl0001x67kjcn0cm0e	cmy3u9hm50000x6wwxpuemnad	dept	zhaoshang	2026-12-29 02:02:50.374
cmy82a4cl0002x67k9dzyhskh	cmy3u9hm50000x6wwxpuemnad	dept	yingjian	2026-12-29 02:02:50.374
cmy82a4cl0003x67kx00j997u	cmy3u9hm50000x6wwxpuemnad	dept	shichang	2026-12-29 02:02:50.374
cmy82a4cl0004x67kscocngvf	cmy3u9hm50000x6wwxpuemnad	dept	kefu	2026-12-29 02:02:50.374
cmy82a4cl0005x67kwn5u5j5o	cmy3u9hm50000x6wwxpuemnad	dept	peixun	2026-12-29 02:02:50.374
cmy82a4cl0006x67kbqwccsq5	cmy3u9hm50000x6wwxpuemnad	dept	yunnan-sysops	2026-12-29 02:02:50.374
cmy82a4cl0007x67kqila3svf	cmy3u9hm50000x6wwxpuemnad	dept	quyu	2026-12-29 02:02:50.374
cmy82a4cl0008x67kgzbkinih	cmy3u9hm50000x6wwxpuemnad	dept	yunnan-online	2026-12-29 02:02:50.374
cmy82a4cl0009x67kujxazklr	cmy3u9hm50000x6wwxpuemnad	dept	compliance	2026-12-29 02:02:50.374
cmy82a4cl000ax67k7r81h4em	cmy3u9hm50000x6wwxpuemnad	module	training	2026-12-29 02:02:50.374
cmy82a4cl000bx67kxqtwanfw	cmy3u9hm50000x6wwxpuemnad	module	course_manage	2026-12-29 02:02:50.374
\.


--
-- Data for Name: sys_users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.sys_users (id, username, display_name, password_hash, role, department, status, is_root_admin, extra_json, created_at, updated_at, deleted_at) FROM stdin;
cmy860b3u0000x63sjdvorw2o	13679198788	赵萌	$2b$10$RZdgj1I2AnRZbCIpyv72xu0akfJ57kZXP26Hn1E6LoRiT/HtH1RSy	staff	quyu	active	f	{"phone": "13679198788", "gender": "female"}	2026-12-29 03:47:11.034	2026-12-29 03:47:11.034	\N
cmy86b6290006x63siu9xfhef	13022117191	李永波	$2b$10$NJnsb2Bt3YbB.3SzQJO/S.rTB0LUvw3oNdZ3Qp4Rpt8sYEbsaANte	staff	zhaoshang	active	f	{"phone": "13022117191", "gender": "male"}	2026-12-29 03:55:37.714	2026-12-29 03:55:37.714	\N
cmy863k530002x63soia097kd	13968680905	苏仕军	$2b$10$xiNEpejw/mdHMVxxwtA3Y..Q5XP.iG5AxiHgl7hydfAN0NOeTon4O	staff	quyu	active	f	{"phone": "13968680905", "gender": "male"}	2026-12-29 03:49:42.711	2026-12-29 03:49:42.711	\N
cmy8658250004x63s6eutbsir	15862590134	杨显林	$2b$10$IQ6IePLnXdqRVy5scXB5UugKwSMYchoHshSMNt5QaciOWZo4o5eFO	staff	quyu	active	f	{"phone": "15862590134", "gender": "male"}	2026-12-29 03:51:00.365	2026-12-29 03:51:00.365	\N
cmy8a7b7g0000x6wwlleo5o4v	15514141616	小邢	$2b$10$tBxuRy8YXPgL2grE.OfVe.ITLsI5pvL4GxNPU5iDEaJZBJBti8MzG	staff	kefu	active	f	{"phone": "15514141616", "gender": "male"}	2026-12-29 05:44:36.219	2026-12-29 05:44:36.219	\N
cmy3u9hm50000x6wwxpuemnad	admin	系统管理员	$2b$10$w26zJyX52QUAu8rt/tIu3u.jpvIAJmXEtm1N3JIxk.cZLRrtbWAtu	admin	zhaoshang	active	t	\N	2026-12-26 03:07:19.277	2026-12-29 02:02:50.319	\N
\.


--
-- Data for Name: training_assignments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.training_assignments (id, store_id, store_name, title, course_id, assignee_name, status, score, progress_pct, due_date, created_at, updated_at) FROM stdin;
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

\unrestrict DbBsIDECjHfVt9O7c202QqH6EQ6rfxd7H7b8jSl2i5Q7ChN2y9JczlrMBhla6kk


package db

import (
	"database/sql"
	"path/filepath"
	"testing"
)

func TestOpenCreatesSchema(t *testing.T) {
	dir := t.TempDir()
	d, err := Open(filepath.Join(dir, "touch.db"))
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	defer d.Close()

	want := []string{
		// HUI-3546 增量轮(0056-0058): 匿名动作会话/恢复凭据/审计事件。
		"action_session_credentials",
		"action_session_events",
		"action_sessions",
		"activity_benefit_facts",
		"agency_relations",
		"agency_subaccount_trail",
		"authorized_return_clicks",
		"authorized_returns",
		// HUI-4593 (0065) 授权域审计
		"authz_audit_log",
		// HUI-4591 (0108-0112) 订购收费账单:价格目录/订阅投影/订单/AI 用量/硬件/退款
		"billing_ai_usage",
		// HUI-4664 (0139) 原单 checkout 接续引用映射(可重建投影)
		"billing_checkout_refs",
		"billing_hardware_fulfillment",
		"billing_hardware_items",
		"billing_order_events",
		"billing_orders",
		"billing_price_catalog",
		"billing_refunds",
		"billing_subscriptions",
		"campaign_assets",
		"campaign_links",
		"campaign_publish_config_revisions",
		"campaign_publish_configs",
		"campaign_rule_revisions",
		"campaign_rules",
		"campaign_saved_copy",
		"campaigns",
		"channel_action_capabilities",
		"channel_admission_control_log",
		"channel_admission_revisions",
		"channel_admissions",
		"content_handoffs",
		"content_media",
		"content_pack_adoptions",
		"content_pack_version_events",
		"content_pack_versions",
		"content_packs",
		"content_production_offers",
		"copy_drafts",
		"copy_jobs",
		"copy_versions",
		"customer_publish_attempts",
		// HUI-1671 增量(0068-0072)
		"deal_offers",
		// HUI-4585 平台适配器表(0119-0120)
		"douyin_provider_refs",
		"douyin_share_ids",
		// HUI-4590 (0087) 外部券核销尝试
		"external_voucher_attempts",
		"extra_jump_actions",
		"extra_jump_clicks",
		"follow_up_navigation_contexts",
		"handoff_credentials",
		// HUI-4587 快手 OAuth state/token 与投稿任务(0122-0123)
		"kuaishou_oauth_states",
		"kuaishou_oauth_tokens",
		"kuaishou_publish_jobs",
		"lead_audit",
		"lead_forms",
		"lead_receipts",
		"lead_submissions",
		"leads_outbox",
		"lib_assets",
		"lib_pool_items",
		"lib_pools",
		"lib_selections",
		"media_access_grants",
		// HUI-4593 修复轮 2 (0065) 店员动作级授权
		"member_permission_grant",
		"members",
		"nfc_tag_groups",
		"nfc_tags",
		// HUI-4592 (0124-0128) 平台运营控制台:审计/演练/操作信封/支持访问/工单
		"ops_audit_log",
		"ops_drills",
		// HUI-4593 (0067) 受信服务端 ops grant
		"ops_grants",
		"ops_operations",
		"ops_support_access",
		"ops_tickets",
		"participation_attempts",
		"participations",
		"private_domain_clicks",
		"private_domain_entries",
		"public_view_stats",
		"publish_adapter_notes",
		"publish_handoff_events",
		"publish_handoffs",
		"publish_reward_ledger",
		"publish_reward_proofs",
		"publish_reward_rules",
		"publish_reward_subjects",
		"reward_benefits",
		"reward_code_pool",
		// HUI-1671 增量(0068-0072)
		"reward_display_codes",
		"reward_expiry_facts",
		"reward_external_issuances",
		"reward_inventory",
		"reward_official_facts",
		"reward_operations",
		"schema_migrations",
		// HUI-2222 (0105-0106): SSO 跨应用跳转短时单用途凭据 + 审计事件。
		"sso_jump_events",
		"sso_jump_grants",
		// HUI-4584 (0043): 门店动作实例模型 + 配置修订 + 公共门店码。
		"store_action_configs",
		// HUI-3553 增量(0050-0055)
		"store_action_content_bindings",
		"store_action_snapshots",
		"store_actions",
		"store_content_pack_adoptions",
		"store_content_pack_version_events",
		"store_content_pack_versions",
		"store_content_packs",
		// HUI-4595 (0091-0092): 门店真实制作交接与受信回流结果。
		"store_content_production_handoffs",
		"store_content_production_results",
		// HUI-4590 增量(0084-0087): 团购套餐目录/适用门店/点击归因/外部券核销事实。
		"store_deal_click_stats",
		"store_deal_offer_stores",
		"store_deal_offers",
		"store_motion_requests",
		// HUI-4589 (0079-0081): 门店服务配置/行为事件/企微回调日志。
		"store_service_configs",
		"store_service_events",
		"store_service_snapshots",
		"store_services",
		"store_storefronts",
		// HUI-1676 (0095-0096) 门店首页版本与发布/回滚事件
		"storefront_publish_events",
		"storefront_versions",
		"stores",
		// HUI-4593 (0066) 连锁模板分发引用
		"template_assignment",
		"tenant_exports",
		"tenants",
		// HUI-1665 增量(0040/0041) & v2 每日命中统计(0142)
		"touchpoint_aliases",
		"touchpoint_daily_stats",
		// HUI-1663 (0129-0131) 实体交付:物理履约/事件账本/补换审计
		"touchpoint_deliveries",
		"touchpoint_delivery_events",
		"touchpoint_delivery_replacements",
		"touchpoint_events",
		"video_template_assignments",
		"video_template_versions",
		"video_templates",
		// HUI-4589 (0081) 企微回调日志（digest-only）
		"wecom_callback_log",
		// HUI-4586 小红书 JS 交接载荷签发(0121)
		"xiaohongshu_handoff_refs",
	}
	got, err := TableNames(d)
	if err != nil {
		t.Fatalf("table names: %v", err)
	}
	if len(got) != len(want) {
		t.Fatalf("tables = %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("tables = %v, want %v", got, want)
		}
	}
}

func TestMigrateIsIdempotent(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "touch.db")
	d, err := Open(path)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if err := Migrate(d); err != nil {
		t.Fatalf("second migrate: %v", err)
	}
	d.Close()

	// reopen: migrations must not re-apply or fail
	d2, err := Open(path)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	defer d2.Close()
}

func TestForeignKeysEnforced(t *testing.T) {
	dir := t.TempDir()
	d, err := Open(filepath.Join(dir, "touch.db"))
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	defer d.Close()
	// campaign row without tenant must be refused by FK
	if _, err := d.Exec(`INSERT INTO campaigns(id,tenant_id,title,public_content,status,starts_at,ends_at,created_by,created_at,updated_at)
		VALUES('cmp_x','tnt_missing','t','', 'draft','','','u','now','now')`); err == nil {
		t.Fatal("expected FK violation for missing tenant, got nil")
	}
}

func TestRewardCostMigrationPreservesUnknownAndPositiveCost(t *testing.T) {
	d, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "legacy-cost.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer d.Close()
	for _, table := range []string{"reward_inventory", "reward_benefits"} {
		if _, err = d.Exec(`CREATE TABLE ` + table + `(id TEXT PRIMARY KEY,cost_minor INTEGER NOT NULL); INSERT INTO ` + table + `(id,cost_minor) VALUES('unknown',0),('positive',150);`); err != nil {
			t.Fatal(err)
		}
	}
	migration, err := migrationsFS.ReadFile("migrations/0134_reward_cost_recorded.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = d.Exec(string(migration)); err != nil {
		t.Fatal(err)
	}
	for _, table := range []string{"reward_inventory", "reward_benefits"} {
		for _, sample := range []struct {
			id       string
			recorded bool
		}{{"unknown", false}, {"positive", true}} {
			var got bool
			if err = d.QueryRow(`SELECT cost_recorded FROM `+table+` WHERE id=?`, sample.id).Scan(&got); err != nil {
				t.Fatal(err)
			}
			if got != sample.recorded {
				t.Fatalf("%s %s recorded=%v", table, sample.id, got)
			}
		}
	}
}

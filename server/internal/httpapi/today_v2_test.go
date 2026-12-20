package httpapi

import (
	"fmt"
	"net/http"
	"strings"
	"testing"
)

func TestTodayV2TouchpointHitsAndOverview(t *testing.T) {
	f := newTPFixture(t, map[string]string{
		"FEATURE_TOUCHPOINT_ENTRY": "on",
		"FEATURE_PUBLIC_CACHE":     "on",
	})
	_, _, _, _, _, _, tp1, _ := tpSeedScene(t, f)

	// Fetch touchpoint details to get its public alias code.
	st, _, tpDoc := f.do(t, "GET", "/api/v1/touchpoints/"+tp1, "sess-owner-a", f.tenA, "")
	mustEqual(t, st, http.StatusOK)
	aliasCode, _ := tpDoc["code"].(string)
	if aliasCode == "" {
		t.Fatalf("expected non-empty alias code in %v", tpDoc)
	}
	expectedURL := "https://h5.test/t/" + aliasCode
	if gotURL, _ := tpDoc["url"].(string); gotURL != expectedURL {
		t.Fatalf("expected backend url %q, got %q", expectedURL, gotURL)
	}

	// Simulate two public NFC/QR scans via /api/v1/public/touchpoints/{code}.
	for i := 0; i < 2; i++ {
		pubSt, _, pubBody := f.do(t, "GET", "/api/v1/public/touchpoints/"+aliasCode, "", "", "")
		mustEqual(t, pubSt, http.StatusOK)
		if tt, _ := pubBody["target_type"].(string); tt != "store" {
			t.Fatalf("expected store target_type, got %v", pubBody)
		}
	}

	// Query store today-overview as owner A.
	ovSt, _, ov := f.do(t, "GET", "/api/v1/stores/"+f.stoA.ID+"/today-overview", "sess-owner-a", f.tenA, "")
	mustEqual(t, ovSt, http.StatusOK)

	metrics, _ := ov["metrics"].(map[string]any)
	if metrics == nil || int64(metrics["touch_hits_today"].(float64)) != 2 || int64(metrics["touches_today"].(float64)) != 2 {
		t.Fatalf("unexpected metrics: %#v", metrics)
	}

	camps, _ := ov["campaigns"].([]any)
	if len(camps) != 2 {
		t.Fatalf("expected 2 store campaigns, got %d (%v)", len(camps), camps)
	}

	tps, _ := ov["touchpoints"].([]any)
	if len(tps) != 2 {
		t.Fatalf("expected 2 store touchpoints, got %d", len(tps))
	}
	var found bool
	for _, raw := range tps {
		row := raw.(map[string]any)
		if row["id"] == tp1 {
			found = true
			if gotURL, _ := row["url"].(string); gotURL != expectedURL {
				t.Fatalf("today-overview touchpoint url=%q want %q", gotURL, expectedURL)
			}
			if hits := int64(row["today_hits"].(float64)); hits != 2 {
				t.Fatalf("expected today_hits=2 for %s, got %d", tp1, hits)
			}
			bars, _ := row["bars_7d"].([]any)
			if len(bars) != 7 || int(bars[6].(float64)) != 2 {
				t.Fatalf("expected bars_7d length 7 ending in 2, got %#v", bars)
			}
		}
	}
	if !found {
		t.Fatalf("tp1 %s missing from today-overview touchpoints", tp1)
	}

	// Store manager A can inspect stoA, but is masked 404 on stoB.
	mgrA, _, _ := f.do(t, "GET", "/api/v1/stores/"+f.stoA.ID+"/today-overview", "sess-mgr-a", f.tenA, "")
	mustEqual(t, mgrA, http.StatusOK)
	mgrB, _, _ := f.do(t, "GET", "/api/v1/stores/"+f.stoB.ID+"/today-overview", "sess-mgr-a", f.tenA, "")
	mustEqual(t, mgrB, http.StatusNotFound)

	// Cross-tenant access masked as 404.
	cross, _, _ := f.do(t, "GET", "/api/v1/stores/"+f.stoA.ID+"/today-overview", "sess-owner-b", f.tenB, "")
	mustEqual(t, cross, http.StatusNotFound)
}

func TestStorefrontPresentationV2DraftAndPublish(t *testing.T) {
	f, _ := newSfFixture(t, true, true)
	acts := f.seedActions(t)

	// Invalid presentation template must fail 400 at draft save.
	badBody := fmt.Sprintf(`{"expected_revision":0,"sections":[{"id":"s1","type":"actions","title":"常用服务","action_ids":[%q]}],"brand_ref":"","presentation":{"template":"neon","hero_title":"测试"}}`, acts["A01"])
	stBad, outBad := f.owner(t, "PUT", "/api/v1/stores/"+f.store1ID+"/storefront-draft", badBody)
	if stBad != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid template, got %d (%v)", stBad, outBad)
	}

	// Valid presentation draft save -> revision 1.
	body := fmt.Sprintf(`{
		"expected_revision":0,
		"sections":[{"id":"s1","type":"actions","title":"常用服务","action_ids":[%q]}],
		"brand_ref":"",
		"presentation":{
			"hero_title":"松烟茶舍 · 来店打卡有礼",
			"hero_subtitle":"碰一碰立领手冲拿铁 8 折券，分享小红书再送手工点心",
			"hero_art":"tea",
			"template":"dark",
			"modules":[{"id":"coupon","label":"消费券权益","enabled":true},{"id":"wifi","label":"连本店 Wi-Fi","enabled":false}]
		}
	}`, acts["A01"])
	stDraft, draft := f.owner(t, "PUT", "/api/v1/stores/"+f.store1ID+"/storefront-draft", body)
	if stDraft != http.StatusOK {
		t.Fatalf("save draft failed: %d %v", stDraft, draft)
	}
	if int(draft["revision"].(float64)) != 1 {
		t.Fatalf("expected draft revision 1, got %v", draft["revision"])
	}
	pres, _ := draft["presentation"].(map[string]any)
	if pres == nil || pres["template"] != "dark" || pres["hero_art"] != "tea" {
		t.Fatalf("expected presentation in draft response, got %#v", draft["presentation"])
	}

	// Preflight summary captures presentation_changed.
	stPre, pre := f.owner(t, "POST", "/api/v1/stores/"+f.store1ID+"/storefront/preflight", "")
	if stPre != http.StatusOK {
		t.Fatalf("preflight failed: %d %v", stPre, pre)
	}
	fp, _ := pre["summary_fingerprint"].(string)
	summaryRaw, _ := pre["change_summary"].([]any)
	var hasPresChange bool
	for _, s := range summaryRaw {
		if strings.HasPrefix(s.(string), "presentation_changed:") {
			hasPresChange = true
		}
	}
	if !hasPresChange || fp == "" {
		t.Fatalf("expected presentation_changed in summary %v (fp=%q)", summaryRaw, fp)
	}

	// Publish with confirmation.
	pubBody := fmt.Sprintf(`{"expected_published_revision":0,"candidate_revision":1,"confirm_changes":true,"summary_fingerprint":%q}`, fp)
	stPub, pub := f.owner(t, "POST", "/api/v1/stores/"+f.store1ID+"/storefront/publish", pubBody)
	if stPub != http.StatusOK {
		t.Fatalf("publish failed: %d %v", stPub, pub)
	}
	storeCode, _ := pub["store_code"].(string)
	if storeCode == "" {
		t.Fatalf("expected store_code in publish response, got %v", pub)
	}

	// Public storefront endpoint serves published presentation cleanly.
	pubGetSt, pubGet := f.do(t, "GET", "/api/v1/public/storefronts/"+storeCode, "", "", "")
	if pubGetSt != http.StatusOK {
		t.Fatalf("public storefront GET failed: %d %v", pubGetSt, pubGet)
	}
	pubPres, _ := pubGet["presentation"].(map[string]any)
	if pubPres == nil || pubPres["hero_title"] != "松烟茶舍 · 来店打卡有礼" || pubPres["template"] != "dark" {
		t.Fatalf("expected published presentation on public storefront, got %#v", pubGet)
	}
}

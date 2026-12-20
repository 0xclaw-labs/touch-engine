package httpapi

import (
	"net/http"
	"time"

	"github.com/bianjiefilm/touch-engine/server/internal/authz"
)

type touchpointTodayView struct {
	touchpointAdminView
	TodayHits int64 `json:"today_hits"`
	Bars7d    []int `json:"bars_7d"`
}

// GET /api/v1/stores/{id}/today-overview — store-scoped operational summary
// for the Today desk: 3 KPIs, store campaigns with live counts, and store
// touchpoints with backend-constructed URLs plus 7-day hit series.
func (s *Server) handleStoreTodayOverview(w http.ResponseWriter, r *http.Request) {
	c := callerFrom(r)
	rec, ok := s.storeForActions(w, r, c)
	if !ok {
		return
	}
	if !s.requireScopedAction(c, authz.ActionReadRecord, authz.RecordScope{TenantID: c.Member.TenantID, StoreID: rec.ID}, true, w) {
		return
	}

	now := time.Now().UTC()
	dayStart := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	facts, err := s.St.StoreTodayOverview(c.Member.TenantID, rec.ID, dayStart, now)
	if err != nil {
		fail(w, http.StatusInternalServerError, "internal", "today overview failed")
		return
	}

	tps := make([]touchpointTodayView, 0, len(facts.Touchpoints))
	for _, item := range facts.Touchpoints {
		tps = append(tps, touchpointTodayView{
			touchpointAdminView: s.touchpointAdminView(item.View, false),
			TodayHits:           item.TodayHits,
			Bars7d:              item.Bars7d,
		})
	}

	var draftPres any
	if draft, _, derr := s.St.GetStorefrontDraft(c.Member.TenantID, rec.ID); derr == nil && draft.Presentation != nil {
		draftPres = draft.Presentation
	}

	out := map[string]any{
		"store":               rec,
		"storefront_revision": facts.StorefrontRevision,
		"metrics":             facts.Metrics,
		"campaigns":           facts.Campaigns,
		"touchpoints":         tps,
		"generated_at":        now.Format(time.RFC3339),
	}
	if draftPres != nil {
		out["presentation"] = draftPres
	}
	writeJSON(w, http.StatusOK, out)
}

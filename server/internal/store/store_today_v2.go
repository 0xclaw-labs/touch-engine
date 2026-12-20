package store

import (
	"fmt"
	"strings"
	"time"
)

// RecordTouchpointHit increments today's UTC hit counter for an alias when
// resolved via public /t/{code}. Fails quietly if alias/tenant are empty.
func (s *Store) RecordTouchpointHit(aliasID, tenantID string, at time.Time) error {
	if strings.TrimSpace(aliasID) == "" || strings.TrimSpace(tenantID) == "" {
		return nil
	}
	utc := at.UTC()
	day := utc.Format("2006-01-02")
	ts := utc.Format(time.RFC3339Nano)
	_, err := s.DB.Exec(
		`INSERT INTO touchpoint_daily_stats(alias_id,tenant_id,day,hits,updated_at) VALUES(?,?,?,1,?)
		 ON CONFLICT(alias_id,day) DO UPDATE SET hits = touchpoint_daily_stats.hits + 1, updated_at = excluded.updated_at`,
		aliasID, tenantID, day, ts,
	)
	return err
}

// StoreTodayMetrics holds today's core store operational numbers.
type StoreTodayMetrics struct {
	TouchesToday         int64 `json:"touches_today"`
	TouchHitsToday       int64 `json:"touch_hits_today"`
	ParticipationsToday  int64 `json:"participations_today"`
	CouponsIssuedToday   int64 `json:"coupons_issued_today"`
	CouponsRedeemedToday int64 `json:"coupons_redeemed_today"`
	PendingConfirm       int64 `json:"pending_confirm"`
}

// TodayCampaignSummary pairs a store campaign with real participation/reward counts.
type TodayCampaignSummary struct {
	Campaign            Campaign `json:"campaign"`
	ParticipationsTotal int64    `json:"participations_total"`
	IssuedTotal         int64    `json:"issued_total"`
	RedeemedTotal       int64    `json:"redeemed_total"`
	TodayIssued         int64    `json:"today_issued"`
	TodayRedeemed       int64    `json:"today_redeemed"`
}

// TouchpointDailySummary pairs a touchpoint view with real 7-day hit counts.
type TouchpointDailySummary struct {
	View      TouchpointView
	TodayHits int64
	Bars7d    []int
}

// StoreTodayFacts aggregates today's store overview in one tenant- & store-scoped pass.
type StoreTodayFacts struct {
	StorefrontRevision int                      `json:"storefront_revision"`
	Metrics            StoreTodayMetrics        `json:"metrics"`
	Campaigns          []TodayCampaignSummary   `json:"campaigns"`
	Touchpoints        []TouchpointDailySummary `json:"touchpoints"`
}

// StoreTodayOverview queries today's operational metrics, campaigns, and
// touchpoint 7-day hit series strictly scoped to one tenant and one store.
func (s *Store) StoreTodayOverview(tenantID, storeID string, dayStart, asOf time.Time) (StoreTodayFacts, error) {
	out := StoreTodayFacts{
		Campaigns:   []TodayCampaignSummary{},
		Touchpoints: []TouchpointDailySummary{},
	}
	if strings.TrimSpace(tenantID) == "" || strings.TrimSpace(storeID) == "" {
		return out, fmt.Errorf("store: tenant_id and store_id are required")
	}
	w := newOpsWindow(dayStart, asOf)
	todayKey := asOf.UTC().Format("2006-01-02")

	if sf, err := s.StorefrontForStore(tenantID, storeID); err == nil {
		out.StorefrontRevision = sf.StorefrontRevision
	}

	var err error
	if out.Metrics.TouchHitsToday, err = s.opsScalar("today_tp_hits",
		`SELECT COALESCE(SUM(d.hits),0)
		 FROM touchpoint_daily_stats d
		 JOIN touchpoint_aliases a ON a.id=d.alias_id
		 WHERE d.tenant_id=? AND a.store_id=? AND d.day=?`,
		[]any{tenantID, storeID, todayKey}); err != nil {
		return out, err
	}
	if out.Metrics.ParticipationsToday, err = s.opsScalar("today_participations",
		`SELECT COUNT(*) FROM participations
		 WHERE tenant_id=? AND store_id=? AND datetime(created_at)>=datetime(?) AND datetime(created_at)<=datetime(?)`,
		[]any{tenantID, storeID, w.startTS, w.endTS}); err != nil {
		return out, err
	}
	if out.Metrics.TouchHitsToday > out.Metrics.ParticipationsToday {
		out.Metrics.TouchesToday = out.Metrics.TouchHitsToday
	} else {
		out.Metrics.TouchesToday = out.Metrics.ParticipationsToday
	}
	if out.Metrics.CouponsIssuedToday, err = s.opsScalar("today_issued",
		`SELECT COUNT(*) FROM reward_benefits
		 WHERE tenant_id=? AND store_id=? AND status IN ('issued','redeemed')
		   AND datetime(issued_at)>=datetime(?) AND datetime(issued_at)<=datetime(?)`,
		[]any{tenantID, storeID, w.startTS, w.endTS}); err != nil {
		return out, err
	}
	if out.Metrics.CouponsRedeemedToday, err = s.opsScalar("today_redeemed",
		`SELECT COUNT(*) FROM reward_benefits
		 WHERE tenant_id=? AND store_id=? AND status='redeemed'
		   AND datetime(redeemed_at)>=datetime(?) AND datetime(redeemed_at)<=datetime(?)`,
		[]any{tenantID, storeID, w.startTS, w.endTS}); err != nil {
		return out, err
	}
	if out.Metrics.PendingConfirm, err = s.opsScalar("today_pending",
		`SELECT COUNT(*) FROM customer_publish_attempts a
		 JOIN campaigns c ON c.id=a.campaign_id
		 WHERE a.tenant_id=? AND c.store_id=? AND a.self_reported=1
		   AND NOT EXISTS (SELECT 1 FROM reward_benefits b WHERE b.tenant_id=a.tenant_id AND b.participation_id=a.id)`,
		[]any{tenantID, storeID}); err != nil {
		return out, err
	}

	campaigns, err := s.ListCampaignsByStore(tenantID, storeID)
	if err != nil {
		return out, err
	}
	for _, camp := range campaigns {
		sum := TodayCampaignSummary{Campaign: camp}
		if sum.ParticipationsTotal, err = s.opsScalar("camp_part_total",
			`SELECT COUNT(*) FROM participations WHERE tenant_id=? AND campaign_id=?`,
			[]any{tenantID, camp.ID}); err != nil {
			return out, err
		}
		if sum.IssuedTotal, err = s.opsScalar("camp_issued_total",
			`SELECT COUNT(*) FROM reward_benefits WHERE tenant_id=? AND campaign_id=? AND status IN ('issued','redeemed')`,
			[]any{tenantID, camp.ID}); err != nil {
			return out, err
		}
		if sum.RedeemedTotal, err = s.opsScalar("camp_redeemed_total",
			`SELECT COUNT(*) FROM reward_benefits WHERE tenant_id=? AND campaign_id=? AND status='redeemed'`,
			[]any{tenantID, camp.ID}); err != nil {
			return out, err
		}
		if sum.TodayIssued, err = s.opsScalar("camp_today_issued",
			`SELECT COUNT(*) FROM reward_benefits WHERE tenant_id=? AND campaign_id=? AND status IN ('issued','redeemed') AND datetime(issued_at)>=datetime(?) AND datetime(issued_at)<=datetime(?)`,
			[]any{tenantID, camp.ID, w.startTS, w.endTS}); err != nil {
			return out, err
		}
		if sum.TodayRedeemed, err = s.opsScalar("camp_today_redeemed",
			`SELECT COUNT(*) FROM reward_benefits WHERE tenant_id=? AND campaign_id=? AND status='redeemed' AND datetime(redeemed_at)>=datetime(?) AND datetime(redeemed_at)<=datetime(?)`,
			[]any{tenantID, camp.ID, w.startTS, w.endTS}); err != nil {
			return out, err
		}
		out.Campaigns = append(out.Campaigns, sum)
	}

	tps, err := s.ListTouchpoints(tenantID, TouchpointFilter{StoreID: storeID})
	if err != nil {
		return out, err
	}
	barsMap, todayHitsMap, err := s.touchpointDailySeries(tenantID, storeID, asOf.UTC())
	if err != nil {
		return out, err
	}
	for _, tp := range tps {
		bars := barsMap[tp.ID]
		if len(bars) != 7 {
			bars = make([]int, 7)
		}
		out.Touchpoints = append(out.Touchpoints, TouchpointDailySummary{
			View:      tp,
			TodayHits: todayHitsMap[tp.ID],
			Bars7d:    bars,
		})
	}
	return out, nil
}

func (s *Store) touchpointDailySeries(tenantID, storeID string, utcNow time.Time) (map[string][]int, map[string]int64, error) {
	days := make([]string, 7)
	dayIdx := make(map[string]int, 7)
	for i := 0; i < 7; i++ {
		d := utcNow.AddDate(0, 0, i-6).Format("2006-01-02")
		days[i] = d
		dayIdx[d] = i
	}
	bars := map[string][]int{}
	today := map[string]int64{}

	rows, err := s.DB.Query(
		`SELECT d.alias_id, d.day, d.hits
		 FROM touchpoint_daily_stats d
		 JOIN touchpoint_aliases a ON a.id=d.alias_id
		 WHERE d.tenant_id=? AND a.store_id=? AND d.day>=? AND d.day<=?`,
		tenantID, storeID, days[0], days[6],
	)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var aliasID, day string
		var hits int64
		if scanErr := rows.Scan(&aliasID, &day, &hits); scanErr != nil {
			return nil, nil, scanErr
		}
		idx, ok := dayIdx[day]
		if !ok {
			continue
		}
		series := bars[aliasID]
		if series == nil {
			series = make([]int, 7)
		}
		series[idx] = int(hits)
		bars[aliasID] = series
		if idx == 6 {
			today[aliasID] = hits
		}
	}
	return bars, today, rows.Err()
}

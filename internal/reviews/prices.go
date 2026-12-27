package reviews

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// MinPriceReports is the fewest prices a summary is built from. Below this,
// one person's bill would pass for what the place costs.
const MinPriceReports = 3

// PricePoint is one reported price and the day it was paid (the visit date,
// or the day of the review when the reviewer gave none).
type PricePoint struct {
	Price float64 `json:"price"`
	Date  string  `json:"date"` // YYYY-MM-DD
}

// PriceSummary aggregates what reviewers say they paid at a target.
type PriceSummary struct {
	Currency string       `json:"currency"`
	Count    int          `json:"count"`
	Median   float64      `json:"median"`
	Min      float64      `json:"min"`
	Max      float64      `json:"max"`
	Recent   []PricePoint `json:"recent"`
}

// PriceSummary covers ETB prices from the last 12 months in published reviews
// by users who are not suspended, counting only each user's latest price. It
// returns nil when fewer than MinPriceReports users have one.
func (r *Repo) PriceSummary(ctx context.Context, targetID uuid.UUID) (*PriceSummary, error) {
	s := PriceSummary{Currency: "ETB"}
	var recent []byte
	err := r.pool.QueryRow(ctx, `
		WITH prices AS (
			SELECT DISTINCT ON (rv.user_id) rv.price_paid AS price, rv.created_at, rv.id,
				COALESCE(rv.experience_date, rv.created_at::date) AS paid_on
			FROM reviews rv
			JOIN users u ON u.id = rv.user_id
			JOIN review_targets t ON t.id = rv.target_id
			WHERE rv.target_id = $1 AND rv.moderation_status = 'published'
				AND t.moderation_status = 'published' AND u.status <> 'suspended'
				AND rv.price_paid IS NOT NULL AND rv.currency = $2
				AND COALESCE(rv.experience_date, rv.created_at::date) >= (now() - interval '12 months')::date
			ORDER BY rv.user_id, paid_on DESC, rv.created_at DESC, rv.id DESC
		)
		SELECT count(*),
			percentile_cont(0.5) WITHIN GROUP (ORDER BY price), min(price), max(price),
			(SELECT json_agg(json_build_object('price', price, 'date', paid_on)
				ORDER BY paid_on DESC, created_at DESC, id DESC)
			 FROM (SELECT * FROM prices ORDER BY paid_on DESC, created_at DESC, id DESC LIMIT 5) latest)
		FROM prices
		HAVING count(*) >= $3`, targetID, s.Currency, MinPriceReports).
		Scan(&s.Count, &s.Median, &s.Min, &s.Max, &recent)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("summarizing prices: %w", err)
	}
	if err := json.Unmarshal(recent, &s.Recent); err != nil {
		return nil, fmt.Errorf("decoding recent prices: %w", err)
	}
	return &s, nil
}

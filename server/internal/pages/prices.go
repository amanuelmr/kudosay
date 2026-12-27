package pages

import (
	"math"
	"strconv"
	"strings"
	"time"

	"github.com/kudosay-platform/backend/internal/reviews"
)

type priceView struct {
	Summary string
	Recent  []pricePointView
}

type pricePointView struct{ Amount, Date, ISODate string }

func newPriceView(b base, s *reviews.PriceSummary) *priceView {
	amount := func(v float64) string { return b.T("price.amount", "value", formatPrice(v)) }
	v := &priceView{Summary: b.T("price.typical", "median", amount(s.Median),
		"min", formatPrice(s.Min), "max", formatPrice(s.Max), "count", s.Count)}
	for _, p := range s.Recent {
		date := p.Date
		if d, err := time.Parse("2006-01-02", p.Date); err == nil {
			date = formatDate(b.Lang, d)
		}
		v.Recent = append(v.Recent, pricePointView{Amount: amount(p.Price), Date: date, ISODate: p.Date})
	}
	return v
}

// formatPrice writes an amount with thousands separators and at most two
// decimals: 1500 -> "1,500".
func formatPrice(v float64) string {
	whole, frac, hasFrac := strings.Cut(strconv.FormatFloat(math.Round(v*100)/100, 'f', -1, 64), ".")
	for i := len(whole) - 3; i > 0; i -= 3 {
		whole = whole[:i] + "," + whole[i:]
	}
	if hasFrac {
		return whole + "." + frac
	}
	return whole
}

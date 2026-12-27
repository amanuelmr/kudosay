package targets

import (
	"encoding/json"
	"slices"
	"strconv"

	"github.com/kudosay-platform/backend/internal/platform/web"
)

// Weekdays are the OpeningHours keys, Monday first.
var Weekdays = []string{"mon", "tue", "wed", "thu", "fri", "sat", "sun"}

// OpeningHours maps a weekday to its [start, end] ranges of "HH:MM". An empty
// list means closed and a missing day unknown. An end before its start runs
// past midnight.
type OpeningHours map[string][][]string

const maxRangesPerDay = 3

// Minutes reads "HH:MM" as minutes after midnight. "24:00" is only valid as
// the end of a range.
func Minutes(s string, isEnd bool) (int, bool) {
	if len(s) != 5 || s[2] != ':' {
		return 0, false
	}
	for _, i := range []int{0, 1, 3, 4} {
		if s[i] < '0' || s[i] > '9' {
			return 0, false
		}
	}
	h, _ := strconv.Atoi(s[:2])
	m, _ := strconv.Atoi(s[3:])
	if m > 59 || h > 24 || (h == 24 && (m != 0 || !isEnd)) {
		return 0, false
	}
	return h*60 + m, true
}

// Validate checks days, formats, range counts and overlaps, including a late
// range running into the next day.
func (o OpeningHours) Validate() error {
	invalid := func(field, why string) error {
		return web.ErrValidation("invalid opening hours").WithDetail(field, why)
	}
	for day, ranges := range o {
		if !slices.Contains(Weekdays, day) {
			return invalid("opening_hours", "unknown day: "+day)
		}
		field := "opening_hours." + day
		if ranges == nil {
			return invalid(field, "must be a list; [] means closed")
		}
		if len(ranges) > maxRangesPerDay {
			return invalid(field, "at most 3 ranges")
		}
		spans := make([][2]int, 0, len(ranges))
		for _, r := range ranges {
			if len(r) != 2 {
				return invalid(field, "each range is [start, end]")
			}
			start, okStart := Minutes(r[0], false)
			end, okEnd := Minutes(r[1], true)
			if !okStart || !okEnd || start == end {
				return invalid(field, `times must be "HH:MM" and differ`)
			}
			if end < start {
				end += 24 * 60
			}
			spans = append(spans, [2]int{start, end})
		}
		slices.SortFunc(spans, func(a, b [2]int) int { return a[0] - b[0] })
		for i := 1; i < len(spans); i++ {
			if spans[i][0] < spans[i-1][1] {
				return invalid(field, "ranges overlap")
			}
		}
	}
	// Every range is well formed by now.
	for i, day := range Weekdays {
		next := Weekdays[(i+1)%len(Weekdays)]
		for _, r := range o[day] {
			start, _ := Minutes(r[0], false)
			end, _ := Minutes(r[1], true)
			if end >= start {
				continue
			}
			for _, n := range o[next] {
				if from, _ := Minutes(n[0], false); from < end {
					return invalid("opening_hours."+day, "runs past midnight into "+next+"'s hours")
				}
			}
		}
	}
	return nil
}

// column is the value to store: NULL when no day is known.
func (o OpeningHours) column() any {
	if len(o) == 0 {
		return nil
	}
	return o
}

// parseOpeningHours validates the loosely typed value of an edit suggestion.
func parseOpeningHours(value any) (OpeningHours, error) {
	raw, err := json.Marshal(value)
	var o OpeningHours
	if err == nil {
		err = json.Unmarshal(raw, &o)
	}
	if err != nil || o == nil {
		return nil, web.ErrValidation("invalid suggestion").WithDetail("opening_hours", "must be an object of days")
	}
	return o, o.Validate()
}

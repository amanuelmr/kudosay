package pages

import (
	"fmt"
	"strings"
	"time"

	"github.com/kudosay-platform/backend/internal/targets"
)

// addis is Africa/Addis_Ababa: UTC+3 all year, so no tzdata is needed.
var addis = time.FixedZone("EAT", 3*60*60)

type hoursLine struct{ Primary, Secondary string }

type hoursDay struct {
	Day     string
	IsToday bool
	Line    hoursLine
}

type hoursView struct {
	// Badge is empty when we can't tell whether the place is open.
	Badge string
	Open  bool
	// Until replaces the today line while yesterday's late range still runs.
	Until *hoursLine
	Today hoursLine
	Week  []hoursDay
}

// internationalTime formats "18:00" as "6:00 PM".
func internationalTime(minutes int) string {
	h, m := minutes/60%24, minutes%60
	suffix := "AM"
	if h >= 12 {
		suffix = "PM"
	}
	return fmt.Sprintf("%d:%02d %s", (h+11)%12+1, m, suffix)
}

// ethiopianTime counts hours from 6:00: 07:00 is 1:00 in the morning.
func ethiopianTime(minutes int, lang string) string {
	h, m := minutes/60%24, minutes%60
	words := [4]string{"night", "morning", "afternoon", "evening"}
	if lang == "am" {
		words = [4]string{"ሌሊት", "ጠዋት", "ከሰዓት", "ማታ"}
	}
	clock := fmt.Sprintf("%d:%02d", (h+5)%12+1, m)
	if lang == "am" {
		return words[h/6] + " " + clock
	}
	return clock + " " + words[h/6]
}

// formatHours writes one day's ranges. English leads with the international
// clock and Amharic with the Ethiopian one; the other follows.
func formatHours(b base, ranges [][]string, known bool) hoursLine {
	if !known {
		return hoursLine{Primary: b.T("hours.unknown")}
	}
	if len(ranges) == 0 {
		return hoursLine{Primary: b.T("hours.closed")}
	}
	if len(ranges) == 1 && ranges[0][0] == "00:00" && ranges[0][1] == "24:00" {
		return hoursLine{Primary: b.T("hours.allDay")}
	}
	var international, ethiopian []string
	for _, r := range ranges {
		start, _ := targets.Minutes(r[0], false)
		end, _ := targets.Minutes(r[1], true)
		international = append(international, internationalTime(start)+" – "+internationalTime(end))
		ethiopian = append(ethiopian, ethiopianTime(start, b.Lang)+" – "+ethiopianTime(end, b.Lang))
	}
	intl, eth := strings.Join(international, ", "), strings.Join(ethiopian, ", ")
	if b.Lang == "am" {
		return hoursLine{Primary: eth, Secondary: intl}
	}
	return hoursLine{Primary: intl, Secondary: eth + " " + b.T("hours.ethiopian")}
}

// formatUntil writes a closing time in both clocks, in formatHours' order.
func formatUntil(b base, end string) *hoursLine {
	minutes, _ := targets.Minutes(end, true)
	intl, eth := internationalTime(minutes), ethiopianTime(minutes, b.Lang)
	if b.Lang == "am" {
		return &hoursLine{Primary: b.T("hours.until", "time", eth), Secondary: intl}
	}
	return &hoursLine{Primary: b.T("hours.until", "time", intl), Secondary: eth + " " + b.T("hours.ethiopian")}
}

// openAt reports whether the place is open at now. known is false when the
// hours don't say either way. lateEnd is set when it is open only because
// yesterday's range runs past midnight.
func openAt(hours targets.OpeningHours, now time.Time) (open, known bool, lateEnd string) {
	local := now.In(addis)
	today := (int(local.Weekday()) + 6) % 7 // Monday first
	minute := local.Hour()*60 + local.Minute()
	span := func(r []string) (int, int) {
		start, _ := targets.Minutes(r[0], false)
		end, _ := targets.Minutes(r[1], true)
		return start, end
	}
	// Yesterday's late range may still be running.
	for _, r := range hours[targets.Weekdays[(today+6)%7]] {
		if start, end := span(r); end < start && minute < end {
			return true, true, r[1]
		}
	}
	ranges, known := hours[targets.Weekdays[today]]
	for _, r := range ranges {
		if start, end := span(r); minute >= start && (minute < end || end < start) {
			return true, true, ""
		}
	}
	return false, known, ""
}

// newHoursView is nil for a place without hours.
func newHoursView(b base, hours targets.OpeningHours, now time.Time) *hoursView {
	if len(hours) == 0 {
		return nil
	}
	v := &hoursView{}
	open, known, lateEnd := openAt(hours, now)
	if lateEnd != "" {
		v.Until = formatUntil(b, lateEnd)
	}
	if open {
		v.Badge, v.Open = b.T("hours.open"), true
	} else if known {
		v.Badge = b.T("hours.closedNow")
	}
	today := (int(now.In(addis).Weekday()) + 6) % 7
	for i, day := range targets.Weekdays {
		ranges, ok := hours[day]
		line := formatHours(b, ranges, ok)
		if i == today {
			v.Today = line
		}
		v.Week = append(v.Week, hoursDay{Day: b.T("hours.day." + day), IsToday: i == today, Line: line})
	}
	return v
}

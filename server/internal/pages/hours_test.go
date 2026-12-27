package pages

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"

	"github.com/kudosay-platform/backend/internal/targets"
)

func TestClocks(t *testing.T) {
	for minutes, want := range map[int][3]string{
		0:          {"12:00 AM", "6:00 night", "ሌሊት 6:00"},
		7 * 60:     {"7:00 AM", "1:00 morning", "ጠዋት 1:00"},
		12*60 + 30: {"12:30 PM", "6:30 afternoon", "ከሰዓት 6:30"},
		18 * 60:    {"6:00 PM", "12:00 evening", "ማታ 12:00"},
		24 * 60:    {"12:00 AM", "6:00 night", "ሌሊት 6:00"},
		23*60 + 59: {"11:59 PM", "5:59 evening", "ማታ 5:59"},
		5*60 + 5:   {"5:05 AM", "11:05 night", "ሌሊት 11:05"},
	} {
		got := [3]string{internationalTime(minutes), ethiopianTime(minutes, "en"), ethiopianTime(minutes, "am")}
		assert.Equal(t, want, got, "%d", minutes)
	}
}

func TestOpenAt(t *testing.T) {
	hours := targets.OpeningHours{
		"mon": {{"08:00", "12:00"}, {"18:00", "02:00"}},
		"tue": {},
	}
	// 2026-12-28 is a Monday; times are Addis, given as UTC.
	at := func(day, hour int) time.Time { return time.Date(2026, 12, day, hour-3, 0, 0, 0, time.UTC) }
	for _, c := range []struct {
		now         time.Time
		open, known bool
		lateEnd     string
	}{
		{at(28, 8), true, true, ""},
		{at(28, 12), false, true, ""},
		{at(28, 23), true, true, ""},
		{at(29, 1), true, true, "02:00"}, // Monday's late range
		{at(29, 2), false, true, ""},
		{at(30, 10), false, false, ""}, // Wednesday is not listed
	} {
		open, known, lateEnd := openAt(hours, c.now)
		assert.Equal(t, [2]bool{c.open, c.known}, [2]bool{open, known}, c.now.String())
		assert.Equal(t, c.lateEnd, lateEnd, c.now.String())
	}

	dicts, err := loadDictionaries()
	assert.NoError(t, err)
	view := newHoursView(base{Lang: "en", dicts: dicts}, hours, at(29, 1))
	assert.Equal(t, &hoursLine{"Open until 2:00 AM", "8:00 night (Ethiopian)"}, view.Until)
}

package targets

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestOpeningHoursValidate(t *testing.T) {
	for name, hours := range map[string]OpeningHours{
		"none":           nil,
		"closed":         {"sun": {}},
		"to midnight":    {"mon": {{"00:00", "24:00"}}},
		"past midnight":  {"fri": {{"18:00", "02:00"}}},
		"meets next day": {"fri": {{"18:00", "02:00"}}, "sat": {{"02:00", "05:00"}}},
		"three adjacent": {"mon": {{"08:00", "12:00"}, {"12:00", "14:00"}, {"18:00", "01:00"}}},
	} {
		assert.NoError(t, hours.Validate(), name)
	}
	for name, hours := range map[string]OpeningHours{
		"unknown day":   {"monday": {}},
		"null day":      {"mon": nil},
		"format":        {"mon": {{"8:00", "18:00"}}},
		"minute":        {"mon": {{"08:60", "18:00"}}},
		"start at 24":   {"mon": {{"24:00", "02:00"}}},
		"after 24":      {"mon": {{"08:00", "24:30"}}},
		"empty span":    {"mon": {{"08:00", "08:00"}}},
		"one time":      {"mon": {{"08:00"}}},
		"four ranges":   {"mon": {{"01:00", "02:00"}, {"03:00", "04:00"}, {"05:00", "06:00"}, {"07:00", "08:00"}}},
		"overlap":       {"mon": {{"12:00", "18:00"}, {"08:00", "13:00"}}},
		"into next day": {"mon": {{"18:00", "09:00"}}, "tue": {{"12:00", "14:00"}, {"08:00", "10:00"}}},
		"sun into mon":  {"sun": {{"20:00", "03:00"}}, "mon": {{"02:00", "10:00"}}},
		"late overlap":  {"mon": {{"18:00", "02:00"}, {"23:00", "23:30"}}},
	} {
		assert.Error(t, hours.Validate(), name)
	}
}

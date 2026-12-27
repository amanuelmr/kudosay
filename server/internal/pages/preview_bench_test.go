package pages

import "testing"

func BenchmarkRenderPreview(b *testing.B) {
	d := previewData{Name: "Abol Coffee House", Context: "Restaurants & Cafés · Bole", ShowAggregate: true, Average: 4.8, Count: 214, Distribution: [5]int{4, 2, 8, 29, 171}, CountLabel: "214 reviews", Lang: "en"}
	if _, err := renderPreview(d); err != nil {
		b.Fatal(err)
	}
	b.ReportAllocs()
	for b.Loop() {
		if _, err := renderPreview(d); err != nil {
			b.Fatal(err)
		}
	}
}

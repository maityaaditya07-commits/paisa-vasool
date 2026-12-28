// The colours of the website, the deck, the PowerPoint file and the video: one flat ground for each page, after the Indian notes
// of 2,000, 50, 100, 5, 200 and 500 rupees. report/report.typ repeats them by hand.
//   bg ground, on text, mute quieter text; ours and base are chart bars, hot marks trouble, rule draws lines
export const INK = "#1B1030", WHITE = "#FFFFFF";
export const GROUNDS = {
  pink: { bg: "#E0087C", on: WHITE, mute: "#FFE4F1", ours: WHITE, base: "#F58CC3", hot: INK, rule: "#F277B5" },
  blue: { bg: "#19B5EA", on: INK, mute: "#123A56", ours: INK, base: "#0B6C92", hot: "#B3005F", rule: "#5CCBF0" },
  lavender: { bg: "#B9A6F2", on: INK, mute: "#3A2E63", ours: INK, base: "#6A56B8", hot: "#B3005F", rule: "#9C87DE" },
  green: { bg: "#00794B", on: WHITE, mute: "#D3EEE1", ours: WHITE, base: "#8FD0B3", hot: "#FF8CC6", rule: "#3A9A74" },
  yellow: { bg: "#FFCB1F", on: INK, mute: "#51400A", ours: "#2440C8", base: "#957000", hot: "#B3005F", rule: "#E0AB00" },
  stone: { bg: "#E9EAE6", on: INK, mute: "#5D566C", ours: "#2440C8", base: "#85867D", hot: "#C4006A", rule: "#CBCCC5" },
};
/** A chart colour by its role on a ground. */
export const mark = (field, c) => { const g = GROUNDS[field]; return { blue: g.ours, tan: g.base, hot: g.hot, ink: g.on, soft: g.mute, rule: g.rule }[c]; };
/** Headlines: Anek at its narrowest. A block set for the page at `size` is drawn this much larger, on tighter lines, so it keeps its height. */
export const HEAD = { grow: 1.14, lead: 0.877, wdth: 75, wght: 800 }, FIGURE = { grow: 1.2, lead: 0.75 };
/** Coins in real light: gold, silver, pink, blue, white. */
export const COIN = [[1.0, 0.74, 0.27], [0.72, 0.86, 1.0], [1.0, 0.03, 0.34], [0.07, 0.13, 0.85], [1.0, 1.0, 1.0]];

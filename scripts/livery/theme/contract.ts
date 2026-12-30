/** What a theme can set, and what has to be readable on what. */

export interface Token {
  name: string;
  /** What it is for. */
  use: string;
  /** Themes have to set these. The rest is worked out from them or has a default. */
  required?: boolean;
}

export const contract: Record<
  "colour" | "hold" | "gauge" | "depth" | "shape" | "type" | "room" | "motion" | "texture",
  Token[]
> = {
  colour: [
    { name: "background", use: "The page", required: true },
    { name: "foreground", use: "Text", required: true },
    { name: "card", use: "Surfaces on the page", required: true },
    { name: "popover", use: "Surfaces that float. Defaults to card" },
    { name: "muted", use: "Wells, tracks and quiet areas", required: true },
    { name: "muted-foreground", use: "Secondary text", required: true },
    { name: "border", use: "The edge of a surface", required: true },
    { name: "separator", use: "Lines inside a surface. Defaults to border" },
    { name: "edge", use: "The edge of a quiet button. Defaults to 16% of foreground" },
    { name: "input", use: "The edge of a control. At least 3:1", required: true },
    { name: "field", use: "The inside of a control. Defaults to card" },
    { name: "primary", use: "The main action", required: true },
    { name: "primary-foreground", use: "Text on primary", required: true },
    { name: "secondary", use: "Less important actions, chips", required: true },
    { name: "secondary-foreground", use: "Text on secondary. Defaults to foreground" },
    { name: "accent", use: "The wash under a pointer. Defaults to 7% of foreground" },
    { name: "signal", use: "What is current, selected or live, and nothing else", required: true },
    { name: "signal-foreground", use: "Text on signal", required: true },
    { name: "grip", use: "What can be moved by hand: the ball of a slider. Defaults to hold-edge" },
    { name: "link", use: "Links in text. Defaults to foreground" },
    { name: "ring", use: "The outer line of the focus style. Defaults to foreground" },
    { name: "destructive", use: "Errors and deleting", required: true },
    { name: "destructive-foreground", use: "Text on destructive", required: true },
    { name: "success", use: "Healthy, done", required: true },
    { name: "warning", use: "Needs attention soon", required: true },
    { name: "info", use: "Worth knowing", required: true },
    { name: "chart-1", use: "First data series. chart-2 to chart-5 follow", required: true },
  ],
  hold: [
    { name: "hold", use: "The fill of the current item. Defaults to signal" },
    { name: "hold-foreground", use: "Text on it. Defaults to signal-foreground" },
    { name: "hold-soft", use: "The fill of something large that is current: a row, a card" },
    { name: "hold-edge", use: "The border of a chosen card. Defaults to foreground" },
    { name: "hold-radius", use: "The corners of the fill. `initial` takes those of what it holds" },
  ],
  gauge: [
    { name: "gauge", use: "The filled part of a meter. Defaults to signal" },
    { name: "gauge-tip", use: "Its last 4 pixels: where it is now" },
    { name: "gauge-height", use: "How thick it is" },
    { name: "gauge-radius", use: "Its corners" },
  ],
  shape: [
    { name: "control-radius", use: "Buttons and inputs. 62.5rem makes pills" },
    { name: "surface-radius", use: "Cards, dialogs and menus. Rows inside follow it" },
    { name: "corner", use: "corner-shape: round, squircle, bevel, notch or scoop" },
    { name: "border-width", use: "Every border" },
  ],
  depth: [
    { name: "depth-control", use: "The shadow of a quiet button. Gone while it is pressed" },
    { name: "depth-fill", use: "The shadow of a filled button" },
    { name: "depth-surface", use: "The shadow of a card" },
    { name: "depth-overlay", use: "The shadow of anything that floats" },
    { name: "sheen-surface", use: "A background image over cards: light from above" },
    { name: "sheen-fill", use: "The same over filled buttons" },
    { name: "frost", use: "A backdrop-filter for what floats, when popover lets something through" },
    { name: "press-shift", use: "How far a pressed button moves down" },
    { name: "press-scale", use: "How much a pressed button shrinks" },
  ],
  type: [
    { name: "font-body", use: "Text and controls" },
    { name: "font-display", use: "Headings and large numbers" },
    { name: "font-code", use: "Code and logs" },
    { name: "display-weight", use: "Weight of headings" },
    { name: "display-tracking", use: "Letter spacing of headings" },
    { name: "display-leading", use: "Line height of the largest headings" },
    { name: "display-stretch", use: "Width of headings, for fonts with a width axis" },
    { name: "size-display", use: "The largest heading. size-title, size-heading and size-subheading follow" },
    { name: "size-figure", use: "Large numbers" },
    { name: "ui-text", use: "Text in controls, menus and tables. Small text is measured from it" },
    { name: "label-weight", use: "Weight of buttons and labels" },
  ],
  room: [
    { name: "spacing", use: "The unit of all padding and gaps. 0.22rem is dense, 0.28rem is generous" },
    { name: "control-height", use: "Height of buttons and inputs" },
  ],
  motion: [
    { name: "duration-fast", use: "Hover and press" },
    { name: "duration-base", use: "Menus and small changes" },
    { name: "duration-slow", use: "Dialogs and sheets" },
    { name: "ease-move", use: "Things that arrive or leave" },
    { name: "ease-settle", use: "Things that slide into place: the hold, a switch" },
    { name: "enter-shift", use: "How far something comes up when it arrives" },
    { name: "enter-scale", use: "How large it starts. 1 is its own size" },
    { name: "enter-gap", use: "The time between the items of a list that arrives" },
  ],
  texture: [
    { name: "canvas", use: "A background image for the page" },
    { name: "canvas-size", use: "Its background-size" },
    { name: "card-header", use: "The fill of card headers. Transparent by default" },
    { name: "card-header-foreground", use: "Text on it" },
    {
      name: "card-header-scheme",
      use: "`dark` when that fill is dark, so the controls on it use their dark colours",
    },
    { name: "card-header-pad", use: "Room below the header text. Set it when card-header has a fill" },
  ],
};

export interface Pair {
  text: string;
  on: string;
  /** What `on` lies on, when it lets something through. The page, if left out. */
  over?: string[];
  /** 4.5 for text, 3 for edges and marks. */
  least: 4.5 | 3;
}

const pair = (text: string, on: string, least: Pair["least"]): Pair => ({ text, on, least });
const text = (name: string, ...on: string[]) => on.map((surface) => pair(name, surface, 4.5));
const mark = (name: string, ...on: string[]) => on.map((surface) => pair(name, surface, 3));

/** Every combination the components use. */
export const pairs: Pair[] = [
  ...text("foreground", "background", "card", "popover", "muted", "signal-soft", "hold-soft"),
  ...text("muted-foreground", "background", "card", "popover", "muted", "signal-soft", "hold-soft"),
  ...text("primary-foreground", "primary"),
  ...text("secondary-foreground", "secondary"),
  ...text("signal-foreground", "signal"),
  { ...pair("hold-foreground", "hold", 4.5), over: ["background", "card", "popover"] },
  ...text("destructive-foreground", "destructive"),
  ...text("link", "background", "card"),
  ...text("success-text", "background", "card", "success-soft"),
  ...text("warning-text", "background", "card", "warning-soft"),
  ...text("info-text", "background", "card", "info-soft"),
  ...text("destructive-text", "background", "card", "popover", "destructive-soft"),
  ...text("card-header-foreground", "card-header"),
  ...mark("input", "background", "card", "field"),
  ...mark("ring", "background", "card"),
  ...mark("hold-edge", "background", "card", "popover"),
  ...mark("grip", "card"),
  ...mark("primary", "background", "card"),
  ...mark("destructive", "card"),
];

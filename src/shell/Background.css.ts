import { style } from "@vanilla-extract/css";
import { paint } from "#app/textures/catalogue";
import { BACKDROP, CROWN } from "#app/textures/page";
import { vars } from "#app/ui/styles/theme.css";

export const TILE = BACKDROP.far.repeat;
export const FAR = 6;
export const NEAR = 3;

// `overflow` cannot clip the fixed backdrop, whose containing block is the viewport: `clip-path` can.
export const clipToPage = style({
  position: "absolute",
  inset: 0,
  zIndex: -1,
  clipPath: "inset(0)",
  background: vars.page,
  pointerEvents: "none"
});

export const background = style({
  position: "fixed",
  inset: 0,
  selectors: {
    "&::before, &::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      background: `0 0 / ${TILE}px`
    },
    "&::before": {
      backgroundImage: paint("backdrop-far")
    },
    "&::after": {
      backgroundImage: paint("backdrop-near")
    },
    "&[data-drift]::before, &[data-drift]::after": {
      bottom: -TILE,
      willChange: "transform"
    },
    "&[data-drift]::before": {
      transform: "translateY(var(--far, 0))"
    },
    "&[data-drift]::after": {
      transform: "translateY(var(--near, 0))"
    }
  }
});

export const crown = style({
  position: "absolute",
  inset: "0 0 auto",
  zIndex: -1,
  height: CROWN.height,
  background: `${paint("crown")} 50% 0 / ${CROWN.width}px ${CROWN.height}px repeat-x`,
  pointerEvents: "none"
});

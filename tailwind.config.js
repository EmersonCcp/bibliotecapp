/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;

module.exports = {
  content: ["./src/**/*.{html,ts}", "./node_modules/flowbite/**/*.js"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        "light-primary": token("primary"),
        "light-on-primary": token("on-primary"),
        "light-primary-container": token("primary-container"),
        "light-on-primary-container": token("on-primary-container"),
        "light-secondary": token("secondary"),
        "light-on-secondary": token("on-secondary"),
        "light-secondary-container": token("secondary-container"),
        "light-on-secondary-container": token("on-secondary-container"),
        "light-tertiary": token("tertiary"),
        "light-on-tertiary": token("on-tertiary"),
        "light-tertiary-container": token("tertiary-container"),
        "light-on-tertiary-container": token("on-tertiary-container"),
        "light-error": token("error"),
        "light-on-error": token("on-error"),
        "light-error-container": token("error-container"),
        "light-on-error-container": token("on-error-container"),
        "light-background": token("background"),
        "light-on-background": token("on-background"),
        "light-surface": token("surface"),
        "light-surface-dim": token("surface-dim"),
        "light-surface-bright": token("surface-bright"),
        "light-surface-container-lowest": token("surface-container-lowest"),
        "light-surface-container-low": token("surface-container-low"),
        "light-surface-container": token("surface-container"),
        "light-surface-container-high": token("surface-container-high"),
        "light-surface-container-highest": token("surface-container-highest"),
        "light-on-surface": token("on-surface"),
        "light-surface-variant": token("surface-variant"),
        "light-on-surface-variant": token("on-surface-variant"),
        "light-outline": token("outline"),
        "light-outline-variant": token("outline-variant"),
        "light-inverse-surface": token("inverse-surface"),
        "light-inverse-on-surface": token("inverse-on-surface"),
        "light-inverse-primary": token("inverse-primary"),
      },
      borderRadius: {
        sm: "4px",
        DEFAULT: "8px",
        md: "12px",
        lg: "16px",
        xl: "24px",
        full: "9999px",
      },
      spacing: {
        "gutter-xs": "4px",
        "gutter-sm": "8px",
        "gutter-md": "16px",
        "gutter-lg": "24px",
        "gutter-xl": "32px",
        section: "48px",
        "page-margin": "32px",
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', "sans-serif"],
        headline: ['"Cormorant Garamond"', "sans-serif"],
        title: ['"Lato"', "sans-serif"],
        body: ['"Lato"', "sans-serif"],
        label: ['"Lato"', "sans-serif"],
        mono: ['"Source Code Pro"', "monospace"],
      },
      fontSize: {
        "display-lg": [
          "40px",
          { lineHeight: "46px", letterSpacing: "-0.5px", fontWeight: "700" },
        ],
        "display-lg-mobile": [
          "28px",
          { lineHeight: "34px", letterSpacing: "-0.25px", fontWeight: "700" },
        ],
        "headline-lg": [
          "30px",
          { lineHeight: "36px", letterSpacing: "-0.25px", fontWeight: "700" },
        ],
        "headline-md": [
          "24px",
          { lineHeight: "30px", letterSpacing: "0px", fontWeight: "600" },
        ],
        "title-lg": [
          "18px",
          { lineHeight: "24px", letterSpacing: "0px", fontWeight: "700" },
        ],
        "title-md": [
          "15px",
          { lineHeight: "21px", letterSpacing: "0px", fontWeight: "700" },
        ],
        "body-lg": [
          "16px",
          { lineHeight: "24px", letterSpacing: "0px", fontWeight: "400" },
        ],
        "body-md": [
          "14px",
          { lineHeight: "21px", letterSpacing: "0px", fontWeight: "400" },
        ],
        "body-sm": [
          "13px",
          { lineHeight: "18px", letterSpacing: "0.1px", fontWeight: "400" },
        ],
        "label-lg": [
          "14px",
          { lineHeight: "20px", letterSpacing: "0.1px", fontWeight: "700" },
        ],
        "label-md": [
          "12px",
          { lineHeight: "16px", letterSpacing: "0.2px", fontWeight: "700" },
        ],
        "label-sm": [
          "11px",
          { lineHeight: "14px", letterSpacing: "0.3px", fontWeight: "700" },
        ],
        "mono-sm": [
          "12px",
          { lineHeight: "16px", letterSpacing: "0px", fontWeight: "500" },
        ],
      },
      transitionDuration: {
        "state-change": "150ms",
        "surface-enter": "250ms",
        "surface-exit": "150ms",
      },
      transitionTimingFunction: {
        "state-change": "ease-out",
        "surface-enter": "cubic-bezier(0.2, 0, 0, 1)",
        "surface-exit": "cubic-bezier(0.3, 0, 1, 1)",
      },
    },
  },
  plugins: [require("flowbite/plugin")],
};

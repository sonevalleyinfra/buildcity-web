import { useEffect, useRef, useState } from "react";
import { startValues } from "../../utils/materialEstimate";
import { feetText, inchesText } from "../../utils/feet";

// The job drawn to the size that was typed, with its measurements on it, like the sketch a contractor makes on site.
const W = 360;
const H = 216;
const COS = Math.cos(Math.PI / 6);
// The far corner is at 0,0 and the near one at the largest x and y; z goes up
const flat = ([x, y, z]) => [(x - y) * COS, (x + y) / 2 - z];

const INK = "#0F172A";
const TOP = "#F5F6F8";
const LEFT = "#DDE1E7";
const RIGHT = "#C6CCD5";
const BRICK = "#C2410C";

const quad = (fill, ...points) => ({ fill, points });

/** The three sides of a box that can be seen */
const box = (x0, y0, z0, x1, y1, z1, [top, left, right] = [TOP, LEFT, RIGHT]) => [
  quad(top, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]),
  quad(left, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]),
  quad(right, [x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [x1, y1, z1]),
];

const between = (n, low, high) => Math.min(high, Math.max(low, n));

/** Bricks on the near side of a wall */
function brickLines(length, y, height, from = 0) {
  const rows = 9;
  const perRow = between(Math.round((length / height) * 5), 4, 14);
  const lines = [];
  for (let r = 0; r <= rows; r += 1) {
    const z = (height * r) / rows;
    if (r > 0 && r < rows) lines.push([[from, y, z], [length, y, z]]);
    if (r === rows) continue;
    for (let c = 0; c <= perRow; c += 1) {
      const x = ((c + (r % 2 ? 0.5 : 0)) * length) / perRow;
      if (x > from && x < length) lines.push([[x, y, z], [x, y, z + height / rows]]);
    }
  }
  return lines;
}

const gridLines = (length, width, z) => {
  const nx = between(Math.round(length / 2), 3, 12);
  const ny = between(Math.round(width / 2), 3, 12);
  const lines = [];
  for (let i = 1; i < nx; i += 1) lines.push([[(length * i) / nx, 0, z], [(length * i) / nx, width, z]]);
  for (let i = 1; i < ny; i += 1) lines.push([[0, (width * i) / ny, z], [length, (width * i) / ny, z]]);
  return lines;
};

// Each scene gets the sizes in feet. marks: [from, to, which way the measurement stands off, its text]
const SCENES = {
  house({ area, floors }, said) {
    const side = Math.sqrt(area);
    const storey = side * 0.32;
    const height = storey * floors;
    const lines = [];
    for (let f = 1; f < floors; f += 1) lines.push([[0, side, storey * f], [side, side, storey * f]], [[side, side, storey * f], [side, 0, storey * f]]);
    const over = side * 0.05;
    const openings = [];
    for (let f = 0; f < Math.round(floors); f += 1) {
      const z = storey * f;
      if (f === 0) openings.push(quad(BRICK, [side * 0.12, side, z], [side * 0.27, side, z], [side * 0.27, side, z + storey * 0.7], [side * 0.12, side, z + storey * 0.7]));
      else openings.push(quad("#fff", [side * 0.12, side, z + storey * 0.32], [side * 0.3, side, z + storey * 0.32], [side * 0.3, side, z + storey * 0.72], [side * 0.12, side, z + storey * 0.72]));
      openings.push(quad("#fff", [side * 0.55, side, z + storey * 0.32], [side * 0.85, side, z + storey * 0.32], [side * 0.85, side, z + storey * 0.72], [side * 0.55, side, z + storey * 0.72]));
      openings.push(quad("#fff", [side, side * 0.75, z + storey * 0.32], [side, side * 0.35, z + storey * 0.32], [side, side * 0.35, z + storey * 0.72], [side, side * 0.75, z + storey * 0.72]));
    }
    return {
      faces: [...box(0, 0, 0, side, side, height), ...openings, ...box(-over, -over, height, side + over, side + over, height + side * 0.045)],
      lines,
      marks: [[[side, 0, 0], [side, 0, height], "right", said.floors === 1 ? "1 floor" : `${said.floors} floors`]],
      caption: `${Number(said.area).toLocaleString("en-IN")} sq ft${said.floors > 1 ? " on each floor" : ""}`,
    };
  },
  slab({ length, width, thickness }, said) {
    const long = Math.max(length, width);
    const t = Math.max(thickness / 12, long * 0.045);
    const legs = long * 0.3;
    const leg = long * 0.045;
    const at = (x, y) => box(x, y, 0, x + leg, y + leg, legs, [LEFT, "#fff", LEFT]);
    return {
      faces: [...at(0, width - leg), ...at(length - leg, 0), ...at(length - leg, width - leg), ...box(0, 0, legs, length, width, legs + t)],
      marks: [
        [[0, width, 0], [length, width, 0], "left", feetText(said.length)],
        [[length, width, 0], [length, 0, 0], "down", feetText(said.width)],
        [[length, 0, legs], [length, 0, legs + t], "right", inchesText(said.thickness)],
      ],
    };
  },
  wall({ length, height, thickness }, said) {
    const t = Math.max(thickness / 12, length * 0.035);
    return {
      faces: box(0, 0, 0, length, t, height, [LEFT, "#FED7AA", "#FDBA74"]),
      lines: brickLines(length, t, height),
      marks: [
        [[0, t, 0], [length, t, 0], "left", feetText(said.length)],
        [[length, 0, 0], [length, 0, height], "right", feetText(said.height)],
        [[length, t, 0], [length, 0, 0], "down", inchesText(said.thickness)],
      ],
    };
  },
  plaster({ length, height }, said) {
    if (said.place === "ceiling") {
      // The room with its near walls left out, and the ceiling over it as if one could see through
      const tall = Math.max(length, height) * 0.42;
      return {
        faces: [
          quad("#fff", [0, 0, 0], [length, 0, 0], [length, height, 0], [0, height, 0]),
          quad(LEFT, [0, 0, 0], [0, height, 0], [0, height, tall], [0, 0, tall]),
          quad(TOP, [0, 0, 0], [length, 0, 0], [length, 0, tall], [0, 0, tall]),
          quad("rgb(253 186 116 / 0.78)", [0, 0, tall], [length, 0, tall], [length, height, tall], [0, height, tall]),
        ],
        lines: [[[length, height, 0], [length, height, tall]]],
        marks: [
          [[0, height, 0], [length, height, 0], "left", feetText(said.length)],
          [[length, height, 0], [length, 0, 0], "down", feetText(said.height)],
        ],
      };
    }
    const t = length * 0.05;
    const done = length * 0.62;
    return {
      // The left part is plastered, the right part is still bare brick
      faces: [...box(0, 0, 0, length, t, height, [LEFT, "#FED7AA", RIGHT]), quad(TOP, [0, t, 0], [done, t, 0], [done + length * 0.07, t, height], [0, t, height])],
      lines: brickLines(length, t, height, done + length * 0.07),
      marks: [
        [[0, t, 0], [length, t, 0], "left", feetText(said.length)],
        [[length, 0, 0], [length, 0, height], "right", feetText(said.height)],
      ],
    };
  },
  floor({ length, width, thickness }, said) {
    const t = Math.max(thickness / 12, Math.max(length, width) * 0.045);
    return {
      faces: box(0, 0, 0, length, width, t),
      lines: gridLines(length, width, t),
      marks: [
        [[0, width, 0], [length, width, 0], "left", feetText(said.length)],
        [[length, width, 0], [length, 0, 0], "down", feetText(said.width)],
        [[length, 0, 0], [length, 0, t], "right", inchesText(said.thickness)],
      ],
    };
  },
  paint({ length, width, height }, said) {
    const marks = [
      [[0, width, 0], [length, width, 0], "left", feetText(said.length)],
      [[length, width, 0], [length, 0, 0], "down", feetText(said.width)],
      [[length, 0, 0], [length, 0, height], "right", feetText(said.height)],
    ];
    if (said.place === "outside") return { faces: box(0, 0, 0, length, width, height, [TOP, "#FDBA74", "#FB923C"]), marks };
    // Looking into the room: the floor and the two far walls
    return {
      faces: [
        quad(TOP, [0, 0, 0], [length, 0, 0], [length, width, 0], [0, width, 0]),
        quad("#FDBA74", [0, 0, 0], [0, width, 0], [0, width, height], [0, 0, height]),
        quad("#FED7AA", [0, 0, 0], [length, 0, 0], [length, 0, height], [0, 0, height]),
        quad("#fff", [length * 0.35, 0, height * 0.35], [length * 0.65, 0, height * 0.35], [length * 0.65, 0, height * 0.75], [length * 0.35, 0, height * 0.75]),
      ],
      marks,
    };
  },
};

const OFFSET = { left: [-0.5, COS], down: [0.5, COS], right: [1, 0] };
const ANCHOR = { left: "end", down: "start", right: "start" };

/** Moves to new sizes over a moment, so a change can be seen happening */
function useGlide(target) {
  const [now, setNow] = useState(target);
  const at = useRef(target);
  const key = target.join();
  useEffect(() => {
    const goal = key.split(",").map(Number);
    const from = at.current;
    if (from.join() === key) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      at.current = goal;
      setNow(goal);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const step = (t) => {
      const k = Math.min(1, Math.max(0, (t - start) / 280));
      const eased = 1 - (1 - k) ** 3;
      at.current = goal.map((v, i) => from[i] + (v - from[i]) * eased);
      setNow(at.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key]);
  return now;
}

const DRAWN = { house: ["area", "floors"], slab: ["length", "width", "thickness"], wall: ["length", "height", "thickness"], plaster: ["length", "height"], floor: ["length", "width", "thickness"], paint: ["length", "width", "height"] };

/** Give it key={work}: every job has its own sizes */
export default function WorkDrawing({ work, values, className = "" }) {
  const start = startValues(work);
  // While a size is empty the drawing keeps the usual one
  const said = Object.fromEntries(Object.entries({ ...start, ...values }).map(([k, v]) => [k, typeof start[k] === "number" && !(Number(v) > 0) ? start[k] : v]));
  const glided = useGlide(DRAWN[work].map((k) => Number(said[k])));
  // A very long and thin shape would be a line: the drawing stops at eight to one
  const sizes = Object.fromEntries(DRAWN[work].map((k, i) => [k, glided[i]]));
  const longest = Math.max(...["length", "width", "height"].map((k) => sizes[k] || 0));
  for (const k of ["length", "width", "height"]) if (sizes[k]) sizes[k] = Math.max(sizes[k], longest / 8);

  const { faces, lines = [], marks, caption } = SCENES[work](sizes, said);
  const points = faces.flatMap((f) => f.points.map(flat));
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((W - 132) / (x1 - x0), (H - (caption ? 48 : 56)) / (y1 - y0));
  const place = (p) => {
    const [x, y] = flat(p);
    return [W / 2 + (x - (x0 + x1) / 2) * scale, (caption ? 10 : 14) + (y - y0) * scale + (H - (caption ? 48 : 56) - (y1 - y0) * scale) / 2];
  };
  const path = (list) => list.map((p) => place(p).map((n) => n.toFixed(1)).join(",")).join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden="true" focusable="false">
      <g stroke={INK} strokeWidth="1.4" strokeLinejoin="round">
        {faces.map((f, i) => <polygon key={i} points={path(f.points)} fill={f.fill} />)}
      </g>
      <g stroke={INK} strokeOpacity="0.45" strokeWidth="0.9">
        {lines.map(([a, b], i) => <polyline key={i} points={path([a, b])} />)}
      </g>
      {marks.map(([from, to, side, text]) => {
        const [dx, dy] = OFFSET[side].map((n) => n * 12);
        const [ax, ay] = place(from);
        const [bx, by] = place(to);
        const [mx, my] = [(ax + bx) / 2 + dx * 1.75, (ay + by) / 2 + dy * 1.75];
        return (
          <g key={side} stroke={BRICK} strokeWidth="1.3" strokeLinecap="round">
            <path d={`M${ax + dx * 0.35} ${ay + dy * 0.35}L${ax + dx * 1.35} ${ay + dy * 1.35}M${bx + dx * 0.35} ${by + dy * 0.35}L${bx + dx * 1.35} ${by + dy * 1.35}M${ax + dx} ${ay + dy}L${bx + dx} ${by + dy}`} />
            <text x={mx} y={my} dy="0.35em" textAnchor={ANCHOR[side]} stroke="none" fill={BRICK} className="rate" fontSize="17">{text}</text>
          </g>
        );
      })}
      {caption && <text x={W / 2} y={H - 9} textAnchor="middle" fill={BRICK} className="rate" fontSize="17">{caption}</text>}
    </svg>
  );
}

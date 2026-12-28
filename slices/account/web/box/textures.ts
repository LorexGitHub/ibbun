import { CanvasTexture, SRGBColorSpace } from "three";
import { ART, STROKES } from "./art.ts";

const NAMES = ["card", "on-card", "edge", "gold", "lacquer"] as const;
export type Paint = Record<(typeof NAMES)[number], string>;

export const readPaint = (from: Element): Paint => {
  const pixel = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const style = getComputedStyle(from);
  const solid = (name: string) => {
    pixel.fillStyle = style.getPropertyValue(`--karuta-${name}`);
    pixel.fillRect(0, 0, 1, 1);
    const [red, green, blue] = pixel.getImageData(0, 0, 1, 1).data;
    return `rgb(${red},${green},${blue})`;
  };
  return { card: solid("card"), "on-card": solid("on-card"), edge: solid("edge"), gold: solid("gold"), lacquer: solid("lacquer") };
};

const drawn = (width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void) => {
  const sheet = Object.assign(document.createElement("canvas"), { width, height });
  draw(sheet.getContext("2d")!);
  const texture = new CanvasTexture(sheet);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

const FACE = { width: 290, height: 405 };

export const faceOf = (columns: readonly string[], paint: Paint, sharp = 1) =>
  drawn(FACE.width * sharp, FACE.height * sharp, (pen) => {
    pen.scale(sharp, sharp);
    pen.fillStyle = paint.edge;
    pen.fillRect(0, 0, FACE.width, FACE.height);
    pen.fillStyle = paint.card;
    pen.fillRect(14, 14, 262, 377);
    const rows = Math.max(...columns.map((column) => column.length));
    const size = Math.min(columns.length === 1 ? 142 : 92, 331 / rows);
    pen.font = `600 ${size}px "Klee One"`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillStyle = pen.strokeStyle = paint["on-card"];
    pen.lineWidth = 3.5;
    columns.forEach((column, place) => {
      const x = 145 + ((columns.length - 1) / 2 - place) * size * 1.16;
      const top = 202 + (0.5 - rows / 2 + place * 0.2) * size;
      [...column].forEach((letter, row) => {
        pen.fillText(letter, x, top + row * size);
        pen.strokeText(letter, x, top + row * size);
      });
    });
  });

export const backOf = (paint: Paint) =>
  drawn(FACE.width, FACE.height, (pen) => {
    pen.fillStyle = paint.edge;
    pen.fillRect(0, 0, FACE.width, FACE.height);
    pen.strokeStyle = paint.gold;
    pen.globalAlpha = 0.55;
    pen.lineWidth = 2;
    for (const row of Array(17).keys()) {
      for (const column of Array(7).keys()) {
        for (const radius of [27, 18, 9]) {
          pen.beginPath();
          pen.arc(column * 58 - 29 + (row % 2) * 29, row * 26 + 26, radius, Math.PI, Math.PI * 2);
          pen.stroke();
        }
      }
    }
    pen.globalAlpha = 1;
    pen.lineWidth = 4;
    pen.strokeRect(11, 11, 268, 383);
  });

export const artOf = (paint: Paint) =>
  drawn(ART.width, ART.height, (pen) => {
    pen.strokeStyle = paint.gold;
    pen.lineCap = "round";
    for (const { d, line, fill } of STROKES) {
      const path = new Path2D(d);
      if (fill) {
        pen.fillStyle = paint[fill];
        pen.fill(path);
      }
      if (line) {
        pen.lineWidth = line;
        pen.stroke(path);
      }
    }
  });

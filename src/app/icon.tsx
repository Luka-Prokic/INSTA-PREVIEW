import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

/** Browser-tab / PWA favicon - 3×3 grid mark (not used in the app chrome). */
export default function Icon() {
  const cells = [0, 1, 2].flatMap((row) =>
    [0, 1, 2].map((col) => ({
      left: 6 + col * 7.5,
      top: 6 + row * 7.5,
      bright: row === 1 && col === 1,
    })),
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#111111",
          borderRadius: 7,
        }}
      >
        <div
          style={{
            position: "relative",
            width: 32,
            height: 32,
            display: "flex",
          }}
        >
          {cells.map((cell) => (
            <div
              key={`${cell.left}-${cell.top}`}
              style={{
                position: "absolute",
                left: cell.left,
                top: cell.top,
                width: 5,
                height: 5,
                borderRadius: 1,
                background: cell.bright ? "#FFFFFF" : "#F4F4F5",
              }}
            />
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}

import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** iOS home-screen icon - same 3×3 grid mark as the favicon. */
export default function AppleIcon() {
  const gap = 14;
  const cell = 36;
  const inset = 28;
  const cells = [0, 1, 2].flatMap((row) =>
    [0, 1, 2].map((col) => ({
      left: inset + col * (cell + gap),
      top: inset + row * (cell + gap),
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
          background: "#111111",
          borderRadius: 40,
          position: "relative",
        }}
      >
        {cells.map((c) => (
          <div
            key={`${c.left}-${c.top}`}
            style={{
              position: "absolute",
              left: c.left,
              top: c.top,
              width: cell,
              height: cell,
              borderRadius: 8,
              background: c.bright ? "#FFFFFF" : "#F4F4F5",
            }}
          />
        ))}
      </div>
    ),
    { ...size },
  );
}

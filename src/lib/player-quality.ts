export type QualityLevel = { index: number; height: number; bitrate: number };

/** Show only actual renditions and the currently reported native video height. */
export function qualityEntries(levels: readonly QualityLevel[], videoHeight = 0) {
  const available = levels.filter(level => level.height > 0);
  const heights = new Set<number>();
  for (const level of available) heights.add(level.height);
  if (videoHeight > 0) heights.add(videoHeight);
  return [...heights].sort((a,b)=>b-a).map(height => ({
    height,
    level: available.filter(item => item.height === height).sort((a,b)=>b.bitrate-a.bitrate)[0],
    currentOnly: height === videoHeight && !available.some(item => item.height === height),
  }));
}

/** Automatic playback still prefers Full HD, then lower resolutions. */
export function preferredLevel(levels: readonly QualityLevel[]) {
  const known = levels.filter(level => level.height > 0);
  return known.filter(level => level.height <= 1080).sort((a,b)=>b.height-a.height||b.bitrate-a.bitrate)[0]
    ?? known.sort((a,b)=>a.height-b.height||b.bitrate-a.bitrate)[0];
}

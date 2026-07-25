import { domToBlob } from 'modern-screenshot';

const TARGET_WIDTH = 1080;

/**
 * Rasterizes an off-screen MatchStoryCard node (360x640) to a 1080x1920 PNG.
 * Scale is derived from the node's own width so the card stays the single source of truth.
 */
export async function generateStoryImage(node: HTMLElement): Promise<Blob> {
  const width = node.offsetWidth || 360;
  const scale = TARGET_WIDTH / width;
  const blob = await domToBlob(node, { scale, type: 'image/png' });
  if (!blob) throw new Error('generateStoryImage: no blob produced');
  return blob;
}

export interface MediaCatalogEntry {
  name: string;
  videoPath: string;
  group: string;
  equip: string;
}

export const EXERCISE_MEDIA: Record<string, MediaCatalogEntry> = {};

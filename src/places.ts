/** City and town centers for place search. Coordinates are public centroids, not a parcel. */
export interface Place {
  name: string
  lat: number
  lon: number
}

export const PLACES: Place[] = [
  { name: 'Boise', lat: 43.615, lon: -116.202 },
  { name: 'Meridian', lat: 43.612, lon: -116.391 },
  { name: 'Nampa', lat: 43.541, lon: -116.564 },
  { name: 'Caldwell', lat: 43.663, lon: -116.687 },
  { name: 'Idaho Falls', lat: 43.492, lon: -112.041 },
  { name: 'Pocatello', lat: 42.871, lon: -112.445 },
  { name: 'Twin Falls', lat: 42.563, lon: -114.461 },
  { name: 'Coeur d\'Alene', lat: 47.677, lon: -116.78 },
  { name: 'Lewiston', lat: 46.416, lon: -117.018 },
  { name: 'Moscow', lat: 46.732, lon: -117.0 },
  { name: 'Sandpoint', lat: 48.276, lon: -116.553 },
  { name: 'Rexburg', lat: 43.826, lon: -111.79 },
  { name: 'Blackfoot', lat: 43.19, lon: -112.345 },
  { name: 'Burley', lat: 42.536, lon: -113.793 },
  { name: 'Hailey', lat: 43.52, lon: -114.315 },
  { name: 'Ketchum', lat: 43.681, lon: -114.364 },
  { name: 'McCall', lat: 44.911, lon: -116.099 },
  { name: 'Mountain Home', lat: 43.133, lon: -115.691 },
  { name: 'Emmett', lat: 43.873, lon: -116.499 },
  { name: 'Payette', lat: 44.078, lon: -116.934 },
  { name: 'Weiser', lat: 44.251, lon: -116.969 },
  { name: 'Salmon', lat: 45.176, lon: -113.896 },
  { name: 'Challis', lat: 44.505, lon: -114.232 },
  { name: 'Stanley', lat: 44.215, lon: -114.936 },
  { name: 'Driggs', lat: 43.723, lon: -111.111 },
  { name: 'American Falls', lat: 42.781, lon: -112.854 },
  { name: 'Soda Springs', lat: 42.654, lon: -111.605 },
  { name: 'Preston', lat: 42.096, lon: -111.877 },
  { name: 'Jerome', lat: 42.724, lon: -114.519 },
  { name: 'Gooding', lat: 42.939, lon: -114.713 },
  { name: 'Rupert', lat: 42.619, lon: -113.677 },
  { name: 'Grangeville', lat: 45.927, lon: -116.122 },
  { name: 'Orofino', lat: 46.479, lon: -116.255 },
  { name: 'Kellogg', lat: 47.538, lon: -116.124 },
  { name: 'Post Falls', lat: 47.718, lon: -116.951 },
  { name: 'Bonners Ferry', lat: 48.691, lon: -116.316 },
  { name: 'St. Anthony', lat: 43.966, lon: -111.682 },
  { name: 'Rigby', lat: 43.673, lon: -111.914 },
  { name: 'Council', lat: 44.73, lon: -116.438 },
  { name: 'Riggins', lat: 45.422, lon: -116.315 },
]

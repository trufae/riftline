# Circuit architecture

## Alpine Crest and Neon Harbor up close

These are paired browser captures from matching camera positions. Select a frame to inspect the full-size view.

| Before | After |
| --- | --- |
| ![Plain Alpine roof](circuits/chalet-before.jpg) | ![Tile relief, ridge caps and a gutter above the windows](circuits/chalet-after.jpg) |
| ![Office wall with a light crossing the windows](circuits/office-before.jpg) | ![Recessed office with the light along the sill](circuits/office-after.jpg) |
| ![Flat paired windows above the Harbor sign](circuits/tower-before.jpg) | ![Interior walls and ceiling visible through double windows](circuits/tower-after.jpg) |
| ![Opaque shop front](circuits/shop-before.jpg) | ![Display wheels behind breakable glass](circuits/shop-after.jpg) |

On Alpine Crest, both slopes use the matching color and height maps from [Poly Haven's clay roof tiles](https://polyhaven.com/a/clay_roof_tiles). The highlights change with the sun. The ridge caps, eaves, gutter and exposed rafters have separate geometry.

In Neon Harbor, look up at a lit room and take a step sideways. The view through each pane shifts with each eye while the metal frames stay in place. The shader traces the line of sight to the back wall, ceiling or side of a shallow room. It fades to the original facade between 45 and 110 metres. The street-level shops have physical displays behind tinted panes that break away on impact.

## Original facade textures

The built-in image generator produced these two textures. The game places them on original geometry and varies the window grid and tint for each building.

### [Ligurian shutters](../public/assets/ligurian_shutters.jpg)

A seamless tileable architectural albedo texture for a 3D racing game. Straight-on, flat orthographic elevation crop of a beautiful real Ligurian seaside apartment wall. Exactly four floors and four tall windows on each floor, a regular grid of 4 by 4, centered in equal-sized cells. Very pale cream white limewash plaster for later tinting, restrained painted trompe-l’oeil carved white window surrounds, dark sage-green louvered shutters partly open or closed in different combinations, a few potted geraniums, fine iron Juliet balconies on a few windows, subtle weathering. Soft neutral daylight, sharp photographic microdetail. Full bleed repeating wall only, no rooftop, no street level, no sky, no people, no border, no perspective or angle. All windows completely inside the image. Portrait 4:5 image.

### [Harbor offices](../public/assets/harbor_offices.jpg)

A seamless tileable architectural texture for a 3D racing game, square. Flat orthographic front elevation crop of a beautiful modern Singapore waterfront skyscraper glass curtain wall at night, midnight navy smoked glass and thin dark metal mullions, soft broken reflections of the skyline. Twelve stories, sixteen bays across, regular grid of windows. About one third of offices lit in groups of two or three, precise visible miniature interior light fixtures, white and warm gold office ceilings, furniture silhouettes, a few lowered blinds, dark mechanical ventilation louvers in places. Crisp, realistic high contrast professional architectural photography. Edge to edge all glass facade. No roof or edge, no text, no signage, no water, no sky, no people, no strong perspective, no lens flare, no border.

### [Alpine chalet rooms](../public/assets/chalet_rooms.jpg)

The built-in image generator made a four-room atlas for Alpine Crest. Each chalet uses a seeded choice of rooms. Daylight brings out reflections in the glass. At night, warm interior lights show through the curtains.

| Day | Night |
| --- | --- |
| ![Reflective panes and curtains on the side of a chalet](circuits/chalet-glass.jpg) | ![Lit chalet rooms and painted timber shutters](circuits/chalet-night.jpg) |

The generation prompt was

> Game asset, a single square 2 by 2 texture atlas of the INSIDE of different alpine Swiss homes visible through open curtains. The game adds the exterior, window frames, mullions and glass in 3D later. Generate only the warm photorealistic interiors directly behind those frames. Perfect 2x2 grid of equal square photographic images edge to edge, precisely split at 50% x and y. Fill the canvas. No margins, no gutters, no borders, no text. Each square shows one realistic small room seen from just inside a window looking inward at eye level, a few metres of depth, straight-on perspective. Realistic softly folded ivory linen or traditional small red gingham curtains hang at left and right edges of each square, loosely gathered to the sides with soft light filtering through. Dark timber ceiling beams, warm household lights, crisp lived-in details, cozy subdued mountain home, varied warmth, lovely shadows. Top left living room with cream curtains, framed landscape print, glowing table lamp on right, chair, books. Top right cottage kitchen with red gingham curtains, stacked white cups and wood shelves, hanging copper pots. Bottom left a softly shadowed bedroom, almost closed white sheer curtains showing luminous folds, hanging ceiling light softly visible behind. Bottom right dining room, amber pendant light, pine wainscot, wooden dining chairs, plants, vase of wildflowers, ivory side drapes. Interiors should read well small behind glass. No people, no visible exterior, no window frames, NO bars or dividers across any room, no window panes covering the images, no visible outdoor light source, no logos or lettering.

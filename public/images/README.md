# Image assets

## Doctors — `public/images/doctors/<slug>.png`
Transparent cutouts (PNG or WebP with alpha), one per doctor, named by slug
(see `src/lib/data/catalog.ts`), e.g. `dr-ahmed-raza.png`.

- Head-and-shoulders to waist, facing camera or slightly turned.
- Background fully removed; crop tight at the top with ~6% headroom.
- Bottom edge cut straight (shoulders/torso touch the bottom of the image).
- Portrait ratio ~4:5, at least 900 px tall.

Missing files fall back to an illustrated silhouette automatically.
Use only photos the clinic has rights to, of the actual doctors.

## Clinic — `public/images/clinic/`
`reception.jpg`, `consultation.jpg`, `waiting-area.jpg`, `exterior.jpg`
(landscape, ≥ 1600 px wide). Missing files show a styled placeholder.

/// Counter plus a 32-bit avalanche mixer. All seeds, including zero, are valid.
pub struct Rng(pub u32);

impl Rng {
    pub fn next(&mut self) -> u32 {
        self.0 = self.0.wrapping_add(0x9e37_79b9);
        let mut n = self.0;
        n = (n ^ (n >> 16)).wrapping_mul(0x7feb_352d);
        n = (n ^ (n >> 15)).wrapping_mul(0x846c_a68b);
        n ^ (n >> 16)
    }

    pub fn range(&mut self, low: f32, high: f32) -> f32 {
        let unit = (self.next() >> 8) as f32 / 16_777_216.0;
        low + (high - low) * unit
    }
}

pub fn buildings(mut rng: Rng) -> Vec<f32> {
    let count = 12 + (rng.next() % 3) as usize;
    let alley = 3 + rng.next() as usize % (count - 5);
    let gap = rng.range(1.6, 2.4);
    let mut remaining = 80.0 - gap;
    let mut x = -40.0;
    let mut parcels = Vec::with_capacity(count * 7);
    let mut style = rng.next() % 6;
    let mut color = rng.next() % 4;
    for i in 0..count {
        if i == alley {
            x += gap;
        }
        // Reserve enough frontage for every parcel still to be generated.
        let left = (count - i - 1) as f32;
        let width = rng.range(
            (remaining - 8.0 * left).max(4.0),
            (remaining - 4.0 * left).min(8.0),
        );
        let height = if rng.next().is_multiple_of(5) {
            rng.range(18.0, 25.0)
        } else {
            rng.range(7.0, 18.0)
        };
        let depth = rng.range(6.0, 10.0);
        style = (style + 1 + rng.next() % 5) % 6;
        color = (color + 1 + rng.next() % 3) % 4;
        parcels.extend_from_slice(&[
            x + width * 0.5,
            -7.0 - depth * 0.5,
            width,
            height,
            depth,
            style as f32,
            color as f32,
        ]);
        x += width;
        remaining -= width;
    }
    parcels
}

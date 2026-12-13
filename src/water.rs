use crate::block::Rng;

const DROP_COUNT: usize = 1800;
const MAX_RIPPLES: usize = 8; // matches street-surfaces.ts shader uniform

struct Ripple {
    x: f32,
    z: f32,
    start: f64,
}

pub struct Water {
    rng: Rng,
    drops: Vec<[f32; 3]>,
    noise: [[f32; 32]; 32],
    ripples: Vec<Ripple>,
}

impl Water {
    pub fn new(mut rng: Rng) -> Self {
        let noise = std::array::from_fn(|_| std::array::from_fn(|_| rng.range(-1.0, 1.0)));
        let drops = (0..DROP_COUNT)
            .map(|_| {
                [
                    rng.range(-40.0, 40.0),
                    rng.range(0.0, 20.0),
                    rng.range(-7.0, 20.0),
                ]
            })
            .collect();
        Self {
            rng,
            drops,
            noise,
            ripples: Vec::new(),
        }
    }

    pub fn step(&mut self, dt: f32, rain: f32) {
        if rain == 0.0 {
            return;
        }
        for [x, y, z] in &mut self.drops {
            // Match the streak direction in actors.ts.
            let fall = 17.0 * dt;
            *x += 0.285 * fall;
            *z += 0.1 * fall;
            if *x > 40.0 {
                *x -= 80.0;
            }
            if *z > 20.0 {
                *z -= 27.0;
            }
            *y -= fall;
            if *y <= 0.0 {
                *y += 20.0;
                *x = self.rng.range(-40.0, 40.0);
                *z = self.rng.range(-7.0, 20.0);
            }
        }
    }

    pub fn drops(&self, rain: f32) -> Vec<f32> {
        let count = (rain * DROP_COUNT as f32).round() as usize;
        self.drops[..count].as_flattened().to_vec()
    }

    // Smooth interpolation over a wrapping lattice gives coherent, advected chop.
    fn noise(&self, x: f32, z: f32) -> f32 {
        let smooth = |t: f32| t * t * (3.0 - 2.0 * t);
        let fx = smooth(x.fract());
        let fz = smooth(z.fract());
        let i = x as usize % 32;
        let j = z as usize % 32;
        let row = |j: usize| self.noise[j][i] * (1.0 - fx) + self.noise[j][(i + 1) % 32] * fx;
        row(j) * (1.0 - fz) + row((j + 1) % 32) * fz
    }

    pub fn waves(&self, t: f32, rain: f32) -> Vec<f32> {
        let mut out = Vec::with_capacity(14 * 81);
        for row in 0..14 {
            let z = row as f32;
            for col in 0..81 {
                let x = col as f32;
                let chop = self.noise(0.7 * x + t * 0.75, 0.9 * z + t * 0.4);
                let swell = (x * 0.45 + z * 1.3 - t * 1.6).sin() * 0.041;
                let wake = (x * 0.82 - z * 0.65 + t * 2.4).sin() * 0.025;
                out.push(swell + wake + chop * (0.035 + rain * 0.035));
            }
        }
        out
    }

    pub fn ripple(&mut self, x: f32, z: f32, now: f64) {
        if !(-40.0..=40.0).contains(&x) || !(7.0..=20.0).contains(&z) {
            return;
        }
        if self.ripples.len() == MAX_RIPPLES {
            self.ripples.remove(0);
        }
        self.ripples.push(Ripple { x, z, start: now });
    }

    pub fn expire(&mut self, now: f64) {
        self.ripples.retain(|r| now - r.start < 2.0);
    }

    pub fn ripples(&self, now: f64) -> Vec<f32> {
        self.ripples
            .iter()
            .flat_map(|r| [r.x, r.z, (now - r.start) as f32])
            .collect()
    }
}

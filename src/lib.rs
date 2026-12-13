//! All positions are in world units; snapshots match the layouts in web/types.ts.
mod block;
mod street;
mod water;

use block::Rng;
use street::Street;
use wasm_bindgen::prelude::*;
use water::Water;

#[wasm_bindgen]
pub struct Simulation {
    buildings: Vec<f32>,
    street: Street,
    water: Water,
    events: Events,
    hour: f64,
    elapsed: f64,
    raining: bool,
    rain_amount: f32,
}

#[wasm_bindgen]
impl Simulation {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32, hour: f32, rain: bool) -> Self {
        // Independent streams: weather changes must not reschedule the UFO or traffic.
        let mut rng = Rng(seed);
        let hour = wrap_hour(hour);
        Self {
            buildings: block::buildings(Rng(rng.next())),
            street: Street::new(Rng(rng.next()), hour),
            water: Water::new(Rng(rng.next())),
            events: Events::new(Rng(rng.next())),
            hour: hour.into(),
            elapsed: 0.0,
            raining: rain,
            rain_amount: if rain { 1.0 } else { 0.0 },
        }
    }

    pub fn set_hour(&mut self, hour: f32) {
        self.hour = wrap_hour(hour).into();
    }

    pub fn set_rain(&mut self, rain: bool) {
        self.raining = rain;
    }

    pub fn tick(&mut self, dt_seconds: f32, auto_time: bool) {
        if !dt_seconds.is_finite() || dt_seconds <= 0.0 {
            return;
        }
        // Substep long frames so a car can't skip a signal. Limit catch-up after sleep.
        let delta = dt_seconds.min(240.0);
        let end = self.elapsed + f64::from(delta);
        let change = if self.raining { delta } else { -delta } / 1.5;
        self.rain_amount = (self.rain_amount + change).clamp(0.0, 1.0);
        while self.elapsed < end {
            let next = (self.elapsed + 1.0 / 30.0).min(end);
            let dt = next - self.elapsed;
            if auto_time {
                self.hour = (self.hour + dt / 10.0) % 24.0;
            }
            self.street
                .step(dt as f32, self.hour as f32, light(self.elapsed));
            self.water.step(dt as f32, self.rain_amount);
            self.elapsed = next;
        }
        self.events.update(self.elapsed);
        self.water.expire(self.elapsed);
    }

    pub fn ripple(&mut self, x: f32, z: f32) {
        self.water.ripple(x, z, self.elapsed);
    }

    pub fn buildings(&self) -> Vec<f32> {
        self.buildings.clone()
    }

    pub fn cars(&self) -> Vec<f32> {
        self.street.cars()
    }

    pub fn people(&self) -> Vec<f32> {
        self.street.people(self.rain_amount)
    }

    pub fn rain(&self) -> Vec<f32> {
        self.water.drops(self.rain_amount)
    }

    pub fn waves(&self) -> Vec<f32> {
        self.water.waves(self.elapsed as f32, self.rain_amount)
    }

    pub fn ripples(&self) -> Vec<f32> {
        self.water.ripples(self.elapsed)
    }

    /// hour, night, rain amount, signal, elapsed seconds, event kind, event progress.
    pub fn state(&self) -> Vec<f32> {
        let hour = self.hour as f32 % 24.0;
        let twilight = ((hour - 17.0) / 4.0)
            .max((7.5 - hour) / 3.0)
            .clamp(0.0, 1.0);
        let night = twilight * twilight * (3.0 - 2.0 * twilight);
        vec![
            hour,
            night,
            self.rain_amount,
            light(self.elapsed) as f32,
            self.elapsed as f32,
            self.events.kind as f32,
            self.events.progress(self.elapsed),
        ]
    }
}

fn wrap_hour(hour: f32) -> f32 {
    if hour.is_finite() {
        hour.rem_euclid(24.0) % 24.0
    } else {
        0.0
    }
}

fn light(elapsed: f64) -> u8 {
    let phase = elapsed % 14.0;
    if phase < 8.0 {
        2
    } else if phase < 9.5 {
        1
    } else {
        0
    }
}

struct Events {
    rng: Rng,
    kind: u8,
    next_change: f64,
}

impl Events {
    fn new(mut rng: Rng) -> Self {
        let next_change = rng.range(24.0, 55.0).into();
        Self {
            rng,
            kind: 0,
            next_change,
        }
    }

    fn duration(&self) -> f64 {
        if self.kind == 1 { 7.0 } else { 0.85 }
    }

    fn update(&mut self, now: f64) {
        while now >= self.next_change {
            if self.kind == 0 {
                self.kind = 1 + (self.rng.next() % 2) as u8;
                self.next_change += self.duration();
            } else {
                self.kind = 0;
                self.next_change += f64::from(self.rng.range(50.0, 115.0));
            }
        }
    }

    fn progress(&self, now: f64) -> f32 {
        if self.kind == 0 {
            0.0
        } else {
            (1.0 - (self.next_change - now) / self.duration()) as f32
        }
    }
}

#[cfg(test)]
mod tests;

use crate::block::Rng;
use std::f32::consts::TAU;

const LANES: [f32; 4] = [1.0, -3.0, -1.0, 3.0];
const STOP: f32 = -3.75; // front bumper stays behind the line at -2
const HEADWAY: f32 = 4.35;

pub struct Street {
    rng: Rng,
    lanes: [Vec<Car>; 4],
    people: Vec<Person>,
}

// Measure distance along each lane, so both directions use the same stop rule.
struct Car {
    position: f32,
    speed: f32,
    cruise: f32,
    color: u32,
}

impl Car {
    fn new(rng: &mut Rng, position: f32) -> Self {
        let cruise = rng.range(4.6, 7.4);
        Self {
            position,
            speed: cruise,
            cruise,
            color: rng.next() % 4,
        }
    }

    fn advance(&mut self, dt: f32, signal: u8, leader: f32) {
        // Cars that already passed the line clear the crossing on amber/red.
        let mut limit = leader - HEADWAY;
        if signal != 2 && self.position <= STOP {
            limit = limit.min(STOP);
        }
        let room = (limit - self.position).max(0.0);
        let braking_speed = (2.0 * 5.0 * room).sqrt();
        self.speed = (self.speed + 3.0 * dt).min(self.cruise).min(braking_speed);
        self.position = (self.position + self.speed * dt).min(limit);
    }
}

fn target(hour: f32, lane: usize) -> usize {
    let total = match hour as u8 {
        1..=5 => 8,
        6 | 20..=22 => 12,
        7..=9 | 17..=19 => 15,
        10..=16 => 14,
        _ => 10,
    };
    total / 4 + usize::from(lane < total % 4)
}

enum Activity {
    Walking,
    Paused,
}

struct Person {
    x: f32,
    z: f32,
    dir: f32,
    pace: f32,
    phase: f32,
    activity: Activity,
    remaining: f32,
    umbrella_threshold: f32,
}

impl Person {
    fn new(rng: &mut Rng, index: usize) -> Self {
        let dir = if rng.next().is_multiple_of(2) {
            1.0
        } else {
            -1.0
        };
        let sidewalk = if index.is_multiple_of(2) { -5.6 } else { 5.4 };
        Self {
            x: -40.0 + (index / 2) as f32 * (80.0 / 12.0) + rng.range(0.3, 6.3),
            z: sidewalk + dir * rng.range(0.2, 0.4),
            dir,
            pace: rng.range(0.85, 1.65),
            phase: rng.range(0.0, TAU),
            activity: Activity::Walking,
            remaining: rng.range(0.5, 18.0),
            umbrella_threshold: rng.range(0.12, 0.75),
        }
    }

    fn step(&mut self, dt: f32, rng: &mut Rng) {
        self.remaining -= dt;
        if self.remaining <= 0.0 {
            match self.activity {
                Activity::Walking => {
                    self.activity = Activity::Paused;
                    self.remaining = rng.range(1.0, 4.0);
                }
                Activity::Paused => {
                    self.activity = Activity::Walking;
                    self.remaining = rng.range(8.0, 25.0);
                }
            }
        }
        match self.activity {
            Activity::Walking => {
                let stride = self.pace * dt;
                self.x += self.dir * stride;
                if self.x.abs() > 40.0 {
                    self.x -= self.dir * 80.0;
                }
                self.phase = (self.phase + stride * 5.0) % TAU;
            }
            Activity::Paused => {
                // Ease the legs back to a neutral stance instead of freezing mid-step.
                if self.phase > std::f32::consts::PI {
                    self.phase = (self.phase + 8.0 * dt).min(TAU) % TAU;
                } else {
                    self.phase = (self.phase - 8.0 * dt).max(0.0);
                }
            }
        }
    }
}

impl Street {
    pub fn new(mut rng: Rng, hour: f32) -> Self {
        // Stagger lanes in world space to keep the initial view free of rows of cars.
        let first = rng.next() as usize % 4;
        let lanes = std::array::from_fn(|lane| {
            let count = target(hour, lane);
            let interval = 80.0 / count as f32;
            let stagger = ((lane + first) % 4) as f32 * 0.25 + rng.range(0.09, 0.16);
            let offset = if LANES[lane] > 0.0 {
                stagger
            } else {
                1.0 - stagger
            };
            (0..count)
                .map(|i| {
                    let position = 40.0 - interval * (offset + i as f32 + rng.range(-0.08, 0.08));
                    Car::new(&mut rng, position)
                })
                .collect()
        });
        let people = (0..24).map(|i| Person::new(&mut rng, i)).collect();
        Self { rng, lanes, people }
    }

    pub fn step(&mut self, dt: f32, hour: f32, signal: u8) {
        for (index, lane) in self.lanes.iter_mut().enumerate() {
            // Front to back: each follower observes the leader's updated position.
            let mut ahead = f32::INFINITY;
            for car in lane.iter_mut() {
                car.advance(dt, signal, ahead);
                ahead = car.position;
            }
            lane.retain(|car| car.position <= 40.0);
            // Adjust density only at the block edges, never by popping a visible car.
            if lane.len() < target(hour, index) && ahead >= -40.0 + HEADWAY {
                lane.push(Car::new(&mut self.rng, -40.0));
            }
        }
        for person in &mut self.people {
            person.step(dt, &mut self.rng);
        }
    }

    pub fn cars(&self) -> Vec<f32> {
        let mut out = Vec::with_capacity(15 * 5);
        for (lane, z) in self.lanes.iter().zip(LANES) {
            let dir = z.signum();
            for c in lane {
                out.extend_from_slice(&[c.position * dir, z, dir, c.color as f32, c.speed]);
            }
        }
        out
    }

    pub fn people(&self, rain: f32) -> Vec<f32> {
        let mut out = Vec::with_capacity(self.people.len() * 5);
        for p in &self.people {
            let umbrella = if rain > p.umbrella_threshold {
                1.0
            } else {
                0.0
            };
            out.extend_from_slice(&[p.x, p.z, p.dir, p.phase, umbrella]);
        }
        out
    }
}

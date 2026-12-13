use super::*;

#[test]
fn seed_and_input_sequence_reproduce_the_entire_frame() {
    let mut a = Simulation::new(0, 21.5, true);
    let mut b = Simulation::new(0, 21.5, true);
    assert_ne!(
        a.buildings(),
        Simulation::new(u32::MAX, 21.5, true).buildings()
    );
    for sim in [&mut a, &mut b] {
        sim.tick(0.4, true);
        sim.set_rain(false);
        sim.tick(29.0, false);
        sim.ripple(3.0, 11.0);
        sim.set_rain(true);
        sim.tick(0.5, true);
    }
    assert_eq!(a.buildings(), b.buildings());
    assert_eq!(a.state(), b.state());
    assert_eq!(a.cars(), b.cars());
    assert_eq!(a.people(), b.people());
    assert_eq!(a.waves(), b.waves());
    assert_eq!(a.ripples(), b.ripples());
    assert_eq!(a.rain(), b.rain());
}

#[test]
fn parcels_fill_block_except_one_alley() {
    for seed in 0..1024 {
        let parcels = block::buildings(Rng(seed));
        let mut edge = -40.0;
        let mut alleys = 0;
        assert_eq!(parcels.len() % 7, 0);
        for &[x, z, width, height, depth, style, color] in parcels.as_chunks::<7>().0 {
            assert!((4.0..=8.0).contains(&width));
            assert!((7.0..=25.0).contains(&height));
            assert!((6.0..=10.0).contains(&depth));
            assert!((z + depth / 2.0 + 7.0).abs() < 0.0001);
            assert!((0.0..=5.0).contains(&style) && style.fract() == 0.0);
            assert!((0.0..=3.0).contains(&color) && color.fract() == 0.0);
            let gap = x - width / 2.0 - edge;
            if gap.abs() > 0.0001 {
                assert!((1.5..2.5).contains(&gap));
                alleys += 1;
            }
            edge = x + width / 2.0;
        }
        assert_eq!(alleys, 1);
        assert!((edge - 40.0).abs() < 0.0001);
    }
}

#[test]
fn clock_wraps_and_manual_time_does_not_pause_the_scene() {
    let mut sim = Simulation::new(7, -3.0, false);
    assert_eq!(sim.state(), [21.0, 1.0, 0.0, 2.0, 0.0, 0.0, 0.0]);
    sim.tick(10.0, false);
    assert_eq!(sim.state()[0], 21.0);
    assert_eq!(sim.state()[4], 10.0);
    sim.set_hour(23.5);
    sim.tick(10.0, true);
    assert!((sim.state()[0] - 0.5).abs() < 0.0001);
    sim.set_hour(36.0);
    assert_eq!(&sim.state()[..2], [12.0, 0.0]);
    sim.set_hour(19.0);
    assert_eq!(sim.state()[1], 0.5);
    let before = sim.state();
    for bad_dt in [0.0, -1.0, f32::NAN, f32::INFINITY] {
        sim.tick(bad_dt, true);
    }
    assert_eq!(before, sim.state());
}

#[test]
fn traffic_stops_restarts_and_preserves_lane_spacing() {
    let mut sim = Simulation::new(7331, 8.0, false);
    assert_eq!(sim.cars().len(), 15 * 5);
    let mut stopped = false;
    let mut amber = false;
    let mut resumed = false;
    for _ in 0..900 {
        sim.tick(0.1, false);
        let light = sim.state()[3];
        amber |= light == 1.0;
        let mut ahead = [f32::INFINITY; 4];
        for &[x, z, dir, color, speed] in sim.cars().as_chunks::<5>().0 {
            assert!(x.abs() <= 40.0 && [1.0, 3.0].contains(&z.abs()));
            assert_eq!(dir, z.signum());
            assert!((0.0..=3.0).contains(&color) && color.fract() == 0.0);
            assert!((0.0..=7.4).contains(&speed));
            let lane = ((z + 3.0) / 2.0) as usize;
            let pos = x * dir;
            assert!(ahead[lane] - pos > 4.3);
            ahead[lane] = pos;
            if light == 0.0 && speed == 0.0 {
                assert!(pos <= -3.75);
                stopped = true;
            }
            if stopped && light == 2.0 && (-3.5..0.0).contains(&pos) && speed > 0.0 {
                resumed = true;
            }
        }
    }
    assert!(amber && stopped && resumed);
    sim.set_hour(3.0);
    sim.tick(40.0, false);
    assert_eq!(sim.cars().len(), 8 * 5);
    sim.set_hour(8.0);
    sim.tick(10.0, false);
    assert_eq!(sim.cars().len(), 15 * 5);
}

#[test]
fn walkers_pause_resume_and_open_umbrellas_as_rain_builds() {
    let mut sim = Simulation::new(35, 14.0, false);
    assert!(sim.rain().is_empty());
    assert!(sim.people().as_chunks::<5>().0.iter().all(|p| p[4] == 0.0));
    sim.set_rain(true);
    sim.tick(0.75, false);
    assert_eq!(sim.state()[2], 0.5);
    let partial = sim.rain().len();
    sim.tick(0.75, false);
    assert_eq!(sim.state()[2], 1.0);
    let drops = sim.rain();
    assert!(partial > 0 && partial < drops.len());
    for &[x, y, z] in drops.as_chunks::<3>().0 {
        assert!(x.abs() <= 40.0 && (0.0..=20.0).contains(&y) && (-7.0..=20.0).contains(&z));
    }
    let mut last = sim.people()[0];
    let mut paused = false;
    let mut resumed = false;
    for _ in 0..300 {
        sim.tick(0.1, false);
        let people = sim.people();
        for &[x, z, dir, phase, umbrella] in people.as_chunks::<5>().0 {
            assert!(x.abs() <= 40.0 && (5.0..=6.0).contains(&z.abs()));
            assert!(dir.abs() == 1.0 && (0.0..std::f32::consts::TAU).contains(&phase));
            assert_eq!(umbrella, 1.0);
        }
        resumed |= paused && last != people[0];
        paused |= last == people[0];
        last = people[0];
    }
    assert!(paused && resumed);
    assert_ne!(drops, sim.rain());
    sim.set_rain(false);
    sim.tick(1.5, false);
    assert!(sim.rain().is_empty());
    assert!(sim.people().as_chunks::<5>().0.iter().all(|p| p[4] == 0.0));
}

#[test]
fn waves_animate_and_clicks_expire_independently() {
    let mut sim = Simulation::new(42, 15.0, false);
    let waves = sim.waves();
    assert_eq!(waves.len(), 14 * 81);
    assert!(waves.iter().all(|h| h.abs() < 0.15));
    sim.ripple(-12.0, 7.0);
    sim.tick(1.0, false);
    sim.ripple(3.0, 18.0);
    assert_ne!(waves, sim.waves());
    assert_eq!(sim.ripples(), [-12.0, 7.0, 1.0, 3.0, 18.0, 0.0]);
    sim.tick(1.0, false);
    assert_eq!(sim.ripples(), [3.0, 18.0, 1.0]);
    sim.tick(1.0, false);
    assert!(sim.ripples().is_empty());
}

#[test]
fn events_have_quiet_intervals_and_bounded_progress() {
    let mut sim = Simulation::new(7, 21.0, false);
    let mut last_end = 0.0;
    let mut prior = 0.0;
    let mut seen = 0;
    for _ in 0..2000 {
        sim.tick(0.25, false);
        let state = sim.state();
        let (time, kind, progress) = (state[4], state[5], state[6]);
        assert!((0.0..=1.0).contains(&progress));
        if kind == 0.0 {
            assert_eq!(progress, 0.0);
            if prior != 0.0 {
                last_end = time;
            }
        } else if prior == 0.0 {
            assert!(kind == 1.0 || kind == 2.0);
            assert!(time - last_end >= 24.0);
            seen += 1;
        }
        prior = kind;
    }
    assert!((4..=10).contains(&seen));
}

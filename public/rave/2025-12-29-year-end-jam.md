```jsx

Event Introduction & Code of Conduct

Welcome
Hello everyone, and welcome to the Algorave India End of Year Jam! It’s been an interesting year for our community, with some major highs and lows and we thought there’s no better way to wrap it up and bring everyone together than by making some noise (and visuals) together.

Today, we’re using Flok, which allows us to inhabit the same code editor in real-time. Because we are sharing a digital space, we want to make sure everyone feels empowered to create, experiment, but remember we do this to have fun.
The Code of Conduct
To keep this space inclusive and creative, we have a few simple rules that we have learnt by doing these things for a few years:

Respect the Canvas: We are here to build on each other's ideas, not delete them. Treat others code and sounds with care. If you want to change something fundamental, try adding to it or transforming it rather than simply erasing it.
Zero Tolerance: As you might already know we have a zero-tolerance policy for harassment, hate speech, or exclusionary language—whether in the chat, the comments of your code, or the visuals you produce.
Embrace the Glitch: This is a jam, not a polished performance. If things break, laugh it off! We’re all learning here.
Space and Active Listening
Live coding and improvisation is as much about listening as it is about typing. To make this work:

Leave Space: Don't feel the need to fill every frequency or pixel. If the sound is getting dense, try 'thinning out' your code. Silence and negative space are just as powerful as a heavy beat.
Active Listening: Before you start a new pattern or hectic visual, take a few seconds to just be in the environment. Listen to what the others are doing. How can your code compliment or add to the current mood without "shouting over" others?
Pass the Mic: If you’ve been leading the rhythm for a while, consider scaling back to let someone else’s melody or visual take center stage. Collaborative coding is a conversation, not a monologue.

Chatroom:

// that accordion is so heartwarming
// phaser magic
// sweet arp saw
// what cool hydra stuff!

// good to have you! cya around
// need to hop to work, this was lovely yall!
// thanks for organizing this ophelia (+1) <3
// thanks for joining and staying up!! see you soon dinefining!
// yass see you and a great jam/day ahead!
// happy holidays!!

// cat is taking up entire canvas haha sadly so she had to go
// now she is back on the whole canvas!!!
// let's bring the cats back
// Justice for felines
// OMG A CAT!!!!!! ~~ !!!! cat is gone :(
/// oooooooooooooooooooooooooooooo

// yaya!!!!

// YAYYYY !!!! Floating cat !!!! <3

// Heyo I need to hop off. Need to head out. this was super fun!!
// best year end partyyyy :D
// will check more on the recordingss. have the bestest new yearrr <3
// see you soon again beatnyks!!! happy new year!!! <3

// SEE YOU :) IT was such a fun jam with y'all!!
// thanks for coming!!! we should jam again!! have a warm (not so cold) new years!

// this was so much fun. thamks everyone nad happy new year <3

// thanks for ending the year on such a great note

// BIG UPS TO ophelia for organising !!!! <3

// Good jamming with you all!
// Thanks anushka for organizing
// Have a good new year peeps!
// PS: I love the cat too much
// cats rule the world!!! thanks cats!!
// thanks everyone for joining and making this sooo much funn!!!!
// HBD Year to everyone!!!

Cursor hangout room:
----------
|        |
----------

```

```jsx
setcpm(100 / 4);

samples("github:sangarshanan/strudel-samples");

setcpm(70 / 4);

_s_chord: chord("<G# Eb C# B#>")
  .voicing()
  .scale("G3:major")
  .s("gm_accordion")
  .room(0.8)
  .gain(0.2);

s_random_mel: n(irand(32).seg(8))
  // .superimpose(x => x.add(8))
  .scale("G1:major")
  .room(0.8)
  .sz(1.3)
  .degradeBy("<0.8 0.6 1>")
  .gain(0.6)
  .lpf(1500)
  .s("supersaw");

setcpm(40 / 4);

_s_random_bass: n(irand(8).sub(8).seg(8))
  .scale("G3:major")
  .gain(0.2)
  .s("sawtooth")
  .distort("1.2: .5")
  .lpf(2000)
  .lpenv(4)
  .almostNever(ply("4 | 2"));

_s_saw: n("2*16".add("0 7 5 3"))
  .scale("G3:major")
  .velocity("[0.6 0.4 0.4 0.3]*8")
  .degradeBy("0.8 0.2")
  .s("supersaw")
  .lpf(2000)
  .room(1)
  .rsize(2);

s_fastarp: n("<0 2 5 7>*2".add("<0 5 2 1>".slow(8)))
  .scale("G3:major")
  .gain(0.2)
  .s("piano")
  .lpf(sine.range(1000, 2500).slow(8))
  .decay(0.2)
  .fast(8);
//.gain(tri.range(0.3, 0.7).slow(16))

// HELL YEAHHH

s_b: s("breaks")
  .decay(8) //.fit()
  .hpf(2000)
  //.scrub(irand(4).div(16).seg(2))
  .sometimes((x) => x.phaser(8))
  .sometimes((x) => x.jux(rev))
  .decay(saw.slow(8))
  .delay(0.7)
  .delaytime(1 / 8)
  .delayfeedback(0.8);

// hit that dubby shit

_s_d: s("[cp [rs [~ sd]]]*2, ~ ~ rim ~")
  .bank("RolandTR909")
  .gain(0.7)
  .phaser(0.8)
  // .delay(0.3)
  .hpf(sine.range(500, 2000).fast(2));
// .delaysync("<2 3 4 1>".div(16))
```

```jsx
b4: s(" gm_fx_crystal").room(0.9).lpf(1000);

b5: n("[0 3 5 2 <[3 0] [3 5]> <[0 5] 2!2 [7 5]>]*4")
  .add("<0 3 5>*2")
  .fast(8)
  .scale("<G2:major G3:major G4:major>*3")
  .euclid(5, 8)
  .decay(0.5)
  .s("~")
  .gain(0.5)
  .room(0.9)
  .lpf(saw.range(200, 2000).slow(8));

_sb_drums: sound("bd*4").struct("1*2").lpf(1500).fast(4);
_cp_drums: sound("~ cp").struct("1*2").lpf(1500).fast(4);
_sc_drums: sound("hh*16").gain(0.9).euclid(6, 16).lpf(3500);
// s_drums: sound("hh:2").struct("1").gain(0.2).euclid(5,8).fast(2).lpf(3500)

_$: n("<0 ~ <0 4>>*8".add(7).off(4 / 16, add(4)))
  .sound("supersaw")
  .scale("E:major")
  .decay(0.2)
  .room(0.5)
  .delay(0.3)
  .lpf(500);
```

```jsx
// THe new visuals will require a refresh
// ophelia- trying to change some hydra, not very used to it

osc([20, 50, 100], -0.125, 0.8)
  //.kaleid(2).rotate(0, 0.2)
  .pixelate([100, 20, 2], 1)
  .modulate(o0, 2)
  //.rotate(()=>(Math.sin(time/8)))
  .brightness(-0.5)
  .out(o1);

// woah! diff!
// hehe
// gotta get creative with parameters and modular arithmetric!
// Actually hydra community folks have a bunch of cool custom libs
// with all sorts of modulation built in
// need to explore
// dang satyarth, this is my main takeaway from this jam
// i can use this in punctual too tho! thats the best part. it so simple!
// noice, good thing math is universal!
cats = Math.floor(time - Math.floor(time));

src(o1)
  .scale(1, 1, window.width / window.height) // ooooooo
  .add(
    src(s0)
      .pixelate(40, [30, 90])
      .repeat(() => 2 + (Math.floor(time) % 5))
      .modulateRotate(noise(1, 0).scrollY(0))
  )
  .hue(0.9)
  .scrollX(0, -0.3)
  .rotate(0, -0.1)
  //.kaleid(5)
  // .diff(src(s0).thresh(()=>0.5+0.5*Math.sin(time*1.666)))
  // .diff(src(o0).scrollX(0.1).scale(1.266))
  // .layer(src(o0).invert().scale(0.9).mask(src(s0).thresh(0.2)))
  .out();

// ginger cat image hehe https://raw.githubusercontent.com/opheliagame/videos/refs/heads/main/cat.png
// mult it or melt it :P
s0.initImage(
  "https://raw.githubusercontent.com/opheliagame/videos/refs/heads/main/cat.png"
);
```

```jsx
kDrums: s("cp bd")
  .beat("1, 2, 5", 8)
  .bank("RolandTR909")
  .sometimes((x) => x.ply("2"))
  .speed(1.4)
  .sometimes(fast(2))
  .lpf(saw.range(100, 1200).slow(16))
  .gain(0.6);

_t: n("[0 1] [2 -] [2 3*2] [2 1] ".add("<0 0 3 2 -3>").add(-20))
  .scale("G2:major")
  .sound("casio")
  .hpf(perlin.range(800, 4500))
  // .lpq(2)
  // .phaser(0.8).sz(1)
  .delay(0.5)
  .cut(0.4)
  .room(1)
  .rsize(3)
  .gain(0.5);

s_whit: s("white!8")
  .decay("<0.05 0.03>*8")
  .lpf(2500)
  .almostNever(ply("4 | 2"))
  .gain("<0 0 0 1>*1");
```

```jsx
// s0.initImage("https://raw.githubusercontent.com/opheliagame/videos/refs/heads/main/cat.png");

// thanks cats!! we all love you!
```

```jsx
-- just hi doesn't seem to work here, so using ihi
t << time * 0.1;
xs << seq $ osc [0.1, 0.2, cos (2)]
        * fract (seq [frt, frt] * seq [2, 4,2]);
r << abs $ osc 0.01 * fy;
col << abs $ cos $ t + [fx*0.1, 0.4, fr*4];

fit 1 $ spin (t)
      $ move [osc 0.01 * rgbr col, osc 0.01 * rgbb col] $ hline xs (r*0.3) * col * 0.075 >> add <> 2;
fb * 0.95 >> add;

-- v << 12; x << ((fx * v) - floor (fx * v)) / (1); y << ((fy * v) - floor (fy * v)) / (1);
--  move [fract (fx * v + t*12), 0]
--       $ setfxy [fx*v, y] $ move [0.5, 0.5] $ circle 0 1 * col * 0.5 >> add;


```

```
cats = Math.floor(time-Math.floor(time))
```

<p align="center"><a href="https://jasurmacrossoft.github.io/eiliq/"><img src="media/hero.webp" width="100%" alt="Eiliq, a small white robot with glowing blue eyes, dancing on top of its own name"></a></p>

<h3 align="center">A little 3D robot that lives on your Windows, Mac or Linux desktop.<br>It hears your music, finds the beat and dances.</h3>

<p align="center"><a href="https://jasurmacrossoft.github.io/eiliq/"><b>Play with it in your browser</b></a> &nbsp;·&nbsp; <a href="https://github.com/JasurMacrossoft/eiliq/releases/latest/download/Eiliq-Setup.exe"><b>Download for Windows</b></a> &nbsp;·&nbsp; <a href="#install"><b>Mac (beta)</b></a> &nbsp;·&nbsp; <a href="#install"><b>Linux</b></a> &nbsp;·&nbsp; <a href="https://github.com/JasurMacrossoft/eiliq/raw/main/media/trailer.mp4">Watch the trailer (sound on)</a></p>

## It dances to whatever you play

![Six robots doing six dances on the same beat: Passinho do Jamal, Lazgi, Griddy, Floss, Gangnam Style and Headbang](media/wall6.webp)

Put on a song in any player. Eiliq listens to your speakers, works out the tempo and the genre, and picks one of 24 dances that fits. Every move is locked to the beat of the real song. Now and then its face turns into a live visualiser.

![Close-up of the robot dancing while its visor shows a sound wave](media/party.webp)

## Call the band

![A robot in a tuxedo dances while small robots play drums, bass, guitar, keyboard and saxophone around it](media/band.webp)

Turn on **Music buddies** and Eiliq listens for the instruments in your song. The robots who play them pop up from behind the taskbar and join in on the beat: drums, keys, guitar, bass, violin, trumpet, sax, flute, dutor and doira. When the music stops, they leave. It is off by default because it uses about 210 MB more memory while music plays.

## Dress it up

![Six robots in different colours and clothes: fur coat, hoodie, chapan, puffer jacket, tuxedo and Santa hat](media/looks.webp)

Ten colour sets, or your own mix of body, accent and eye colours. Five outfits and six hats, each in any fabric colour. The clothes are generated in code to fit its body, down to the fur.

## Your windows are its playground

![The robot jumps from one window to another and chases a butterfly](media/desk.webp)

It walks along title bars, jumps between windows, plays ball, chases butterflies, peeks from behind the edge of the screen and falls asleep when you leave. Move a window and it rides along. Pet it, poke it, throw it. Poke it too much and it gets angry.

## It points at whoever is calling you

![A message arrives, the robot runs to the app icon and points at it](media/notify.webp)

When an app sends a notification, Eiliq runs over and points at its icon. Click the robot to open the app.

## It has feelings about this

![Eight faces: happy, surprised, in love, starstruck, angry, sleepy, dizzy and confused](media/faces.webp)

It cannot talk. It chirps, giggles, purrs and snores in 4 and 8 bit sounds that are synthesised on the fly.

## Talk to it, in English or Uzbek

Right-click the robot, turn on the microphone and say:

| Say | It does |
| --- | --- |
| “Hey robot, dance” / “do the Jamal” | dances |
| “Hey robot, come here” / “follow me” / “go hide” | moves around |
| “Hey robot, what song is this” | shows the genre and tempo |
| “Hey robot, wear a hoodie” / “change your color” | changes its look |
| “Hey robot, call the band” / “stop the band” | music buddies |
| “Hey robot, set a timer for five minutes” | counts down on its face |
| “Hey robot, next song” / “volume up” | controls your music |
| “Hey robot, take a screenshot” / “open the browser” / “lock the computer” | helps out |

You can also call it “Eiliq”. In Uzbek: “Eylik, raqsga tush”. A double click or `Ctrl+Alt+E` makes it listen too.

## Private by design

Speech, tempo and genre are all recognised on your computer. No audio is uploaded and there is no account. For notifications it uses the name of the app, never the text of the message. The microphone is off until you turn it on. The app has no analytics; only the browser demo counts visits, anonymously and without cookies.

## Install

**Windows 10 or 11, 64-bit.** [Download Eiliq-Setup.exe](https://github.com/JasurMacrossoft/eiliq/releases/latest/download/Eiliq-Setup.exe) and run it. The installer is not code-signed, so SmartScreen may show a warning: choose **More info**, then **Run anyway**. 

**Mac, macOS 13 or later (beta).** Download the zip for [Apple silicon](https://github.com/JasurMacrossoft/eiliq/releases/latest/download/Eiliq-mac-arm64.zip) or [Intel](https://github.com/JasurMacrossoft/eiliq/releases/latest/download/Eiliq-mac-x64.zip), open it and move Eiliq to Applications. The app is not notarised by Apple, so the first start is blocked: open **System Settings › Privacy & Security**, scroll down and choose **Open Anyway**.

**Ubuntu, Debian, Mint, 64-bit.** [Download the .deb](https://github.com/JasurMacrossoft/eiliq/releases/latest/download/Eiliq-linux-amd64.deb), then:

```sh
sudo apt install ./Eiliq-linux-amd64.deb
```

**Other Linux, 64-bit.** [Download the AppImage](https://github.com/JasurMacrossoft/eiliq/releases/latest/download/Eiliq-linux-x86_64.AppImage), make it executable and run it. It needs FUSE, and `parec`, `pactl`, `dbus-monitor` and `dbus-send` for music and notifications; most desktops have them.

Eiliq starts with your computer; you can switch that off in its settings.

### On a Mac

- **This is a beta that has not been run on a real Mac yet.** It was built and checked on another system. If it does not start or something is off, please open an issue.
- To dance, it needs macOS 14.2 or later and the permission to record system audio; macOS asks when music first plays.
- To point at notifications, it watches the badges in your Dock. Allow Eiliq under **Privacy & Security › Accessibility**. The next and previous song commands need this too.
- It recognises song titles from Music and Spotify only.

### On Linux

- It runs best in an X11 session. On Wayland it runs through XWayland, so it only notices windows and cursor movement of X11 apps, and it cannot take screenshots.
- It points at the window of the app that called you, not at the icon in the dock.
- The Linux version is new and was tested on Ubuntu 24.04 in a virtual desktop, not yet on many real ones. If something is off, please open an issue.


## Good to know

- Genre detection is a guess and is sometimes wrong. Brazilian funk is recognised from the track title only.
- Instrument detection is a guess too. Drums and bass are the most reliable; keys, guitar, sax and trumpet are mixed up more often.
- Voice commands have been tested with synthetic voices, not yet with many real people. If it mishears you, please open an issue.
- It uses roughly 16% of one CPU core while awake on the machine it was built on.

## Build it yourself

You need Node.js 22+, and the .NET SDK on Windows `gcc`, `libx11-dev` and `unzip` on Linux, or the Xcode command line tools on a Mac.

```sh
git clone https://github.com/JasurMacrossoft/eiliq && cd eiliq
npm install
npm run setup    # downloads the offline speech models, about 90 MB
npm run helper   # builds the small native helper
npm start        # on Linux: npm run start:linux
npm run dist     # makes the installer for your system
npm run demo     # the browser version, on http://127.0.0.1:8080
```

| | |
| --- | --- |
| `renderer/robot.js`, `face.js` | the 3D model and the visor shader, all procedural |
| `renderer/pet.js` | behaviour, physics, moods |
| `renderer/dances.js` | the dances, each one a function of the beat |
| `renderer/music.js` | tempo tracking and genre |
| `renderer/wardrobe.js`, `look.js`, `clothes.js` | colours, clothes and hats |
| `renderer/buddies.js`, `band.js` | the band |
| `renderer/commands.js` | voice commands; add your language here |
| `helper/` | native helpers: C# for Windows, C for macOS and Linux |
| `os/linux.js` | notifications, players and speaker audio on Linux |
| `web/`, `index.html` | the browser demo |

Eiliq is released under the [MIT licence](LICENSE). It is built with Electron, three.js, Vosk, YAMNet and ONNX Runtime; their licences are in [THIRD-PARTY.txt](THIRD-PARTY.txt).

The clips above are the real app code running on a drawn desktop. Eiliq is a fan-made project and is not affiliated with Energize Lab or its Eilik robot.

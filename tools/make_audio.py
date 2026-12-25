#!/usr/bin/env python3
"""Generates Hollowmere's narration and gunshots with ElevenLabs, then finishes them with ffmpeg.
Needs ELEVENLABS_API_KEY in the environment. Existing files are kept: delete one to have it made again.
  python3 tools/make_audio.py [voices|sounds|all]"""
import json, os, subprocess, sys, urllib.request, concurrent.futures as cf
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'audio'); API = 'https://api.elevenlabs.io/v1/'
RAW = os.environ.get('RAW_DIR', '/tmp/hollowmere-raw'); os.makedirs(RAW, exist_ok=True)
# speaker: voice, direction, finishing filter
LOUD = 'silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-18:TP=-2:LRA=9'
def pitch(k): return f'asetrate=44100*{k},aresample=44100,atempo={1/k:.4f}'
CAST = {
  'nora':  ('EXAVITQu4vr4xnSDxMaL', '[quiet, tense, under her breath]', LOUD),
  'eli':   ('bIHbv24MWmeRgasZH58o', '[weak, frightened, slight Southern accent]', LOUD),
  'mae':   ('XrExE9yKIg1WjnnlVkGX', '[weary older woman, soft Southern drawl]', pitch(.96) + ',' + LOUD),
  'grace': ('cgSgspJ2msm6clMCkdW9', '[little girl, sing-song, Southern accent]', pitch(1.12) + ',' + LOUD),
  'abel':  ('N2lVS1w4EtoT3dr4eOWO', '[low gravelly menace, slow deep Southern drawl]', pitch(.88) + ',bass=g=4:f=120,aecho=.8:.5:38|61:.16|.1,' + LOUD),
  'beast': ('N2lVS1w4EtoT3dr4eOWO', '[monstrous guttural growl, enraged, Southern drawl]', None),
}
BEAST = f"[0:a]asplit=3[a][b][c];[a]{pitch(.74)}[a1];[b]{pitch(.52)},lowpass=f=900,volume=1.3[b1];[c]{pitch(.8)},vibrato=f=27:d=.35,highpass=f=300,volume=.5[c1];[a1][b1][c1]amix=inputs=3:normalize=0,asoftclip=type=tanh,aecho=.8:.6:55|97:.22|.14,{LOUD}[o]"
D = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
L = []  # id, speaker, subtitle it belongs to (None for notes), what is spoken, extra direction
def say(i, who, sub, spoken=None, d=''): L.append((i, who, sub, spoken or sub, d))
def quoted(i, who, name, line, d=''): L.append((i, who, f'{name}: "{line}"', line, d))
A = lambda i, l, d='': quoted(i, 'abel', 'Abel', l, d); B = lambda i, l, d='': quoted(i, 'beast', 'Abel', l, d); E = lambda i, l, d='': quoted(i, 'eli', 'Eli', l, d); N = lambda i, l, d='': quoted(i, 'nora', 'Nora', l, d); T = lambda i, l, s=None, d='': say(i, 'nora', l, s, d)
T('t_place', 'Hollowmere Parish. 2:14 a.m.', 'Hollowmere Parish. Two fourteen, a.m.'); N('n_letter', "Eli's letter said the Grell place. This has to be it.")
A('a_hello', "Well now. Ain't you a long way from home.", '[amused]'); A('a_supper', "Your brother's restin'. Why don't you stay for supper?", '[mock politeness]')
for k, l in enumerate(["There you are...", "I can hear you breathin', girl.", "Ain't no use hidin'. This house talks to me.", "Supper's gettin' cold!", "Come sit with the family.", "You come all this way just to run?"]): A(f'a_chase{k}', l)
for k, l in enumerate(["Rats in the walls again.", "You'll get hungry. They always get hungry.", "Go on and hide. Mire'll find you."]): A(f'a_lost{k}', l, '[muttering]')
for k, (l, sp) in enumerate([("Hrrk— that stings, little girl.", None), ("Ha! Again!", None), ("Girl, lead don't hurt no river.", None)]): say(f'a_hurt{k}', 'abel', f'Abel: "{l}"', sp or l, '[laughing through pain]')
for k, l in enumerate(["Can't go in there... she won't let me...", "Mae's lamp. MAE'S LAMP. Put it out!"]): A(f'a_safe{k}', l, '[distressed]')
say('a_nobody', 'abel', 'Abel: "NOBODY. LEAVES. THE TABLE!"', 'Nobody leaves the table!', '[shouting with rage]'); A('a_mire', 'Mire... I gave you everything. Give me... what you promised.', '[pleading, trembling, exhausted]')
for k, l in enumerate(["Sit. DOWN.", "We are all family down there.", "The Mire keeps what it loves!"]): B(f'b_boss{k}', l)
B('b_call0', 'Children! Come to supper!', '[roaring]'); B('b_call1', "The river don't let go!", '[roaring]'); A('a_last', 'Mae...? Is supper... done?', '[dying, gentle, confused]')
E('e_came', 'Nora...? You actually came.'); N('n_walk', 'Can you walk? Get to the boat. Now.', '[urgent]'); E('e_what', "Nora... what's happening to him?", '[horrified]'); E('e_not', "Nora! That ain't Abel anymore!", '[shouting, panicked]'); E('e_shells', 'Nora! Shells! By the cage!', '[shouting]'); E('e_gone', "He's gone. Nora... he's really gone.", '[breathless relief]'); N('n_boat', 'The boat. Go!', '[urgent]')
E('e_walls', 'Nora... the walls. They knew our names.', '[hollow, shaken]'); N('n_back', "Don't look back. Just keep your eyes on me.", '[gentle]'); E('e_over', 'Is it over?'); N('n_over', "It's over. We're going home.", '[tender, tired]')
T('t_up', "He's getting back up...", d='[whispering]'); T('t_knees', "He drops to his knees. It won't last.", "He's down. It won't last."); T('t_lamp', "The lantern's warmth steadies your hands. Progress saved.", "The lantern's still warm. My hands have stopped shaking.")
T('t_jam', "Jammed from the outside. There's no going back.", d='[afraid]'); T('t_snap', 'The chain snaps and slithers into the mud.', "That's it. The chain's off."); T('t_chain', 'Chained shut — from the outside. Someone wanted to keep people IN.', 'Chained shut... from the outside. Someone wanted to keep people in.')
T('t_heron', 'The heron key turns with a heavy clunk.', 'It fits.'); T('t_plate', "A brass plate shaped like a heron. There's a keyhole in its eye."); T('t_gateup', 'The gate shudders up on its chain.', "Come on, come on... there it goes."); T('t_gate', 'A roll-up gate. The motor is dead. No power.', "A roll-up gate. The motor's dead. No power.")
T('t_roots', "Roots as thick as my arm. There's no way out."); T('t_fuse', 'The fuse seats with a spark. Lights stutter on across the garage.', "Got it. The lights are coming on."); T('t_box', 'The fuse box. The main fuse slot is empty and scorched.', 'The fuse box. The main slot is empty... and scorched.')
T('t_cellar', 'The cellar. It smells like a riverbed. Something is moving down here.', "It smells like a riverbed down here. Something's moving.", '[whispering]'); T('t_weep', 'The walls are weeping silt... Something crawled out of them.', 'The walls are weeping silt... Oh God. Something just crawled out of them.', '[horrified whisper]')
T('t_tinct', 'Bitter. Burns going down. Your hands stop shaking.', 'Bitter. Burns going down. That helps.'); T('t_slam', 'The front door slams behind you.', '[gasps] The door!'); T('t_shackle', 'The shackle drops open.', "That's the number. It's open."); T('t_budge', "It doesn't budge.", "No. That's not it.")
T('p_shotgun', 'Shotgun acquired. Two barrels, both loaded.', 'A shotgun. Two barrels, both loaded.'); T('p_pistol', 'Pistol acquired. 7 rounds loaded.', 'A pistol. Seven rounds. Better than a knife.')
T('p_cutters', 'Picked up Bolt Cutters.', "Bolt cutters. These'll do for that chain."); T('p_heron', 'Picked up Heron Key.', 'A key... shaped like a heron.'); T('p_fuse', 'Picked up Cartridge Fuse.', "A fuse. That's what I need."); T('p_ammo', 'Picked up Handgun Ammo.', 'Nine millimeter rounds.'); T('p_shells', 'Picked up Shotgun Shells.', 'Shotgun shells.'); T('p_tinct', 'Picked up Bitterroot Tincture.', 'Bitterroot tincture.')
# notes, read by whoever wrote them; the ones hiding a lock digit get one take per digit
R = lambda i, who, t, d='': L.append((i, who, None, t, d))
R('q1', 'eli', "Nora. The truck died on the levee road outside Hollowmere. A family called the Grells took me in. Kind folks, I thought. Supper every night at seven, everyone at the table, nobody leaves till Mr. Grell says grace.\n\nHe never eats. He just watches us.\n\nThere's something in the walls of this house. Black and wet, like river silt. Sometimes I hear it breathing.\n\nIf I'm not home by the first, don't come looking.\n\nI mean it. Eli.", '[reading a letter aloud, uneasy]'); R('q2', 'nora', 'The postmark is three weeks old.')
R('r1', 'mae', "I keep the bolt cutters out here now, where Abel can't find them.\n\nEvery night he chains the front door from the outside, so none of us can leave. Says the Mire told him to. Says the river gave him back after the flood, and now it wants a family to keep.\n\nHe used to be a gentle man.\n\nIf anyone finds this: cut the chain, and don't stay for supper.\n\nMae Grell.")
R('n1', 'mae', "Power to the garage has been out since the storm. Main fuse blew.\n\nThere's a spare in this room somewhere. The garage gate won't lift without power, and that gate's the only way down to the boathouse.\n\nAbel goes down to the boathouse every night with a plate of food.\n\nWe don't have any animals.", '[uneasy]')
R('u1', 'grace', "Grace's supper rules!\nOne. Nobody leaves the table.\nTwo. Papa sits at the head.\nThree. The boathouse is for Papa only.\nFour. Don't look at the walls when they move.\n\nI saw Papa's boathouse number written on his hand.")
R('v1', 'abel', "The Mire keeps what it loves.\nThe new boy is strong. He will sit at our table forever.", '[muttering, feverish]'); R('v2', 'abel', "Must not forget. Silt eats the memory... silt eats the memory... silt eats the...", '[muttering, trailing off]')
R('w1', 'mae', "Abel changed the boathouse code again. He can't hold numbers in his head anymore, so he hides them round the house like a squirrel."); R('w2', 'mae', "Grace knows the first. God knows where the middle one went.", '[whispering]')
for k, d in enumerate(D): R(f'u_{k}', 'grace', f'The first number is {d}.'); R(f'v_{k}', 'abel', f'The boathouse lock... second turn is {d}.', '[muttering]'); R(f'w_{k}', 'mae', f'He scratched the last digit into the bench here. {d.capitalize()}.')
S = [ # name, seconds, takes, prompt, finishing
  ('gun', 2.0, 3, 'Single 9mm handgun gunshot fired indoors, extremely loud sharp transient crack, punchy low-end thump, short wooden room reverb tail, realistic close-up recording, no music', None),
  ('shotgun', 2.8, 3, 'Single 12 gauge double-barrel shotgun blast fired indoors, massive deep explosive boom, sharp attack, heavy bass, long rolling reverberant tail, realistic close-up recording, no music', None),
  ('reload', 1.4, 1, 'Pistol reload: magazine ejected, new magazine slapped in, slide racked, crisp metallic close-up, no music', None),
  ('sgreload', 2.0, 1, 'Double-barrel shotgun reload: break open, two shells dropped in, barrels snapped shut, crisp close-up, no music', None),
  ('dry', .6, 1, 'Empty handgun trigger dry fire single metallic click, close-up', None),
  ('roar', 3.0, 2, 'Huge drowned swamp monster roaring in fury, wet guttural, deep, terrifying, close-up, horror creature, no music', None),
  ('transform', 7.0, 1, 'Horrific body transformation: bones cracking and stretching, wet flesh tearing, thick mud bubbling, roots creaking and growing, intensifying, horror, no music', None),
  ('row', 2.6, 2, 'Wooden rowboat oars, one slow rowing stroke on a calm lake: oarlock creak, blade dips, water swirl, drips, quiet dawn, no music', None),
]
def post(path, body, out):
  q = urllib.request.Request(API + path, json.dumps(body).encode(), {'xi-api-key': os.environ['ELEVENLABS_API_KEY'], 'Content-Type': 'application/json'})
  try: data = urllib.request.urlopen(q, timeout=90).read()
  except urllib.error.HTTPError as e: raise SystemExit(f'{out}: {e.code} {e.read()[:300]}')
  open(out, 'wb').write(data)
def ff(*a): subprocess.run(['ffmpeg', '-v', 'error', '-y', *a], check=True)
def voice(l):
  i, who, sub, text, d = l; out = f'{ROOT}/v/{i}.mp3'; raw = f'{RAW}/{i}.mp3'; vid, base, flt = CAST[who]
  if os.path.exists(out): return
  if not os.path.exists(raw): post(f'text-to-speech/{vid}?output_format=mp3_44100_128', {'text': f'{base}{d} {text}', 'model_id': MODEL, 'voice_settings': {'stability': .5, 'similarity_boost': .8}}, raw)
  ff('-i', raw, *(['-filter_complex', BEAST, '-map', '[o]'] if who == 'beast' else ['-af', flt]), '-ac', '1', '-ar', '44100', '-b:a', '64k', out)
def sound(s):
  n, dur, takes, prompt, _ = s
  for k in range(takes):
    out = f'{ROOT}/s/{n}{k}.mp3'; raw = f'{RAW}/s_{n}{k}.mp3'
    if os.path.exists(out): continue
    if not os.path.exists(raw): post('sound-generation?output_format=mp3_44100_128', {'text': prompt, 'duration_seconds': dur, 'prompt_influence': .6}, raw)
    ff('-i', raw, '-af', 'silenceremove=start_periods=1:start_threshold=-38dB', '-ac', '1', '-ar', '44100', '-b:a', '96k', out)
MODEL = 'eleven_v4'
if __name__ == '__main__':
  what = sys.argv[1] if len(sys.argv) > 1 else 'all'; only = set(sys.argv[2:])
  print('characters:', sum(len(l[3]) + len(CAST[l[1]][1]) + len(l[4]) + 1 for l in L), 'lines:', len(L), 'sound seconds:', sum(s[1] * s[2] for s in S))
  if what == 'count': raise SystemExit
  jobs = ([(voice, l) for l in L if not only or l[0] in only] if what in ('voices', 'all') else []) + ([(sound, s) for s in S if not only or s[0] in only] if what in ('sounds', 'all') else [])
  with cf.ThreadPoolExecutor(3) as ex:
    for f in [ex.submit(a, b) for a, b in jobs]: f.result()
  dur = lambda p: round(float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p])), 2)
  json.dump({'lines': {l[2]: l[0] for l in L if l[2]}, 'len': {l[0]: dur(f'{ROOT}/v/{l[0]}.mp3') for l in L if os.path.exists(f'{ROOT}/v/{l[0]}.mp3')}}, open(f'{ROOT}/voices.json', 'w'), indent=0, ensure_ascii=False)

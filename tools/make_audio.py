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
  'toll':  ('pqHfZKP75CvOlQylNhV4', '[old bayou fisherman, hoarse, Louisiana accent]', LOUD),
  'pastor': ('JBFqnCBsd6RMkjVDRZzb', '[elderly preacher, hushed, ashamed]', LOUD),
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
# the longer night
G = lambda i, l, d='': quoted(i, 'grace', 'Grace', l, d)
N('n_in1', 'Three weeks without a word. Then one letter, postmarked Hollowmere.'); N('n_in2', "It said, don't come looking."); N('n_in3', 'He knows me better than that.'); N('n_loud', "God, that's loud. They'll all hear it.")
T('t_seven', "Seven o'clock. The case swings open. There's a key inside.", "Seven o'clock... There's a key inside."); T('t_tick', 'The clock ticks twice and stops. Nothing.', 'No. Not that one.'); N('n_card', "A place card. It's got my name on it.", '[frightened]'); N('n_look', 'They only move when I look away. Keep the light on them.', '[terrified, whispering]')
N('n_grace', '...Grace?', '[whispering]'); G('g_chairs', 'Shh. He counts the chairs.', '[whispering]'); G('g_yours', "One of them's yours.", '[whispering]'); N('n_hold', "Hold still. I'm getting you out."); E('e_lock', "You can't. That's a church lock. Grace has the only key."); N('n_drown', 'The little girl? Eli, she drowned.')
E('e_know', 'I know. She still comes down to supper.', '[haunted]'); E('e_under', "There's something under the chapel. It's what keeps getting him back up."); E('e_belt', 'I got this off his belt. It opens the iron gate. Go, before he misses it.', '[urgent whisper]'); E('e_hurry', 'Under the chapel, Nora. Please hurry.'); E('e_got', 'You got it. You actually got it.', '[relieved]')
N('n_child', "Somebody's out there. That's a child."); N('n_eyes', "No eyes. They're listening. Walk, don't run.", '[barely audible whisper]'); N('n_drain', "The water's going down. The crypt's open."); A('a_bell', "Who's ringin' that bell?", '[calling out from far away, furious]')
N('n_beat', "It's beating. It's got a heartbeat.", '[horrified]'); N('n_getsup', 'This is what gets up when he falls.'); N('n_roots', 'Three roots are feeding it. Cut those first.')
G('g_sleep', 'You put it to sleep.', '[gentle]'); G('g_papa', "Papa wasn't bad. He just couldn't stop hearing it.", '[sad]'); N('n_need', "Grace, he's got my brother. I need the key to the cage.", '[gentle]'); G('g_hid', "I hid it. So he couldn't put anybody else in there."); G('g_pipe', "The big pipe goes home. Tell Papa supper's over."); G('g_time', "I'll come get him when it's time.", '[gentle]')
A('a_go', "Go on, then. Mire's hungry too.", '[chuckling]'); N('n_water', "Something's moving in the water."); N('n_dogs', 'Dogs. They were dogs, once.'); N('n_sing', "Listen. Somebody's singing."); N('n_mae', '...Mae?', '[whispering, heartbroken]'); N('n_dust', "Nobody's dusted up here in years. But the lamps are lit."); N('n_pulse', 'I can feel it through the floor. Like a pulse.'); N('n_home', "The cellar. I'm back under the house.")
A('a_feel', 'I can feel you down there, girl. What did you DO?', '[wounded, raging]'); N('n_winch', 'The bridge is up, and somebody took the winch handle.'); G('g_mine', "That one's mine."); G('g_soft', 'Walk soft. The big one hears best.', '[whispering]'); G('g_all', "They've all come down to supper.", '[whispering]')
N('n_truck', "Eli's truck. Somebody covered it up. Like they were putting it to bed."); N('n_abel', "Abel Grell. At rest. The dirt's been pushed up from underneath.", '[uneasy]'); N('n_stone', 'Grace Grell. Aged nine years. There are fresh flowers on it.', '[sad]'); N('n_altar', "Supper's laid here, too."); G('g_late', "Come on, Papa. It's late.", '[tender]')
T('t_iron', 'An iron gate, chained to its posts. A path runs down into the swamp behind it.', 'A path runs down into the swamp behind it.'); T('t_cold', 'The gate drags open. The air on the other side is colder.', "It's colder on this side."); T('t_little', 'The little key turns without a sound.', "Grace's room."); T('t_child', "A child's door. Locked. There are scratches on the inside of the frame.", "A child's door. There are scratches on the inside.")
T('t_stnote', 'The stair door. Locked. Somebody pushed a note out underneath it.', "Locked. There's a note, pushed out underneath."); T('t_stclock', "Locked. Mae's note says the key is in the hall clock."); T('t_sthang', 'Locked. The key is hanging in the hall clock.', "Locked. I left the key in the clock."); N('n_supper', 'Not that. Eli wrote about supper in his letter. Every night at seven.'); T('t_black', 'Black water, right up to the top step. Something has to drain it.', 'Black water, right up to the top step.')
T('p_harp', 'Harpoon gun acquired. Quiet, and it hits like a truck.', 'A harpoon gun. Quiet.'); T('p_flare', 'Flare gun acquired. What it hits keeps burning.', 'A flare gun. This will burn.'); T('p_gatekey', 'Picked up Churchyard Key.', 'The churchyard key.'); T('p_cagekey', 'Picked up Cage Key.', "It's freezing cold."); T('p_nurkey', "Picked up Grace's Key.", "Grace's key."); T('p_winch', 'Picked up Winch Handle.', 'The winch handle.')
# the Lodger, and Abel's late entrance
N('n_what', 'What... what is that?', '[frightened whisper]'); N('n_behind', 'Not with that thing behind me.', '[tense, under her breath]'); N('n_hello', 'Hello...? Eli?', '[calling softly, nervous]'); N('n_ceil', "It's on the ceiling.", '[barely breathing, terrified whisper]'); N('n_light', "It doesn't like the light. Keep the light on it.", '[shaken, whispering]'); N('n_pell', 'Mr. Pell. Room at the top of the stairs.', '[quiet, sad]'); E('e_run', 'Nora... behind you!', '[shouting, terrified]')
# notes, read by whoever wrote them; the ones hiding a lock digit get one take per digit
R = lambda i, who, t, d='': L.append((i, who, None, t, d))
R('q1', 'eli', "Nora. The truck died on the levee road outside Hollowmere. A family called the Grells took me in. Kind folks, I thought. Supper every night at seven, everyone at the table, nobody leaves till Mr. Grell says grace.\n\nHe never eats. He just watches us.\n\nThere's something in the walls of this house. Black and wet, like river silt. Sometimes I hear it breathing.\n\nIf I'm not home by the first, don't come looking.\n\nI mean it. Eli.", '[reading a letter aloud, uneasy]'); R('q2', 'nora', 'The postmark is three weeks old.')
R('r1', 'mae', "I keep the bolt cutters out here now, where Abel can't find them.\n\nEvery night he chains the front door from the outside, so none of us can leave. Says the Mire told him to. Says the river gave him back after the flood, and now it wants a family to keep.\n\nHe used to be a gentle man.\n\nIf anyone finds this: cut the chain, and don't stay for supper.\n\nMae Grell.")
R('n1', 'mae', "Power to the garage has been out since the storm. Main fuse blew.\n\nThere's a spare in this room somewhere. The garage gate won't lift without power, and that gate's the only way down to the boathouse.\n\nAbel goes down to the boathouse every night with a plate of food.\n\nWe don't have any animals.", '[uneasy]')
R('u1', 'grace', "Grace's supper rules!\nOne. Nobody leaves the table.\nTwo. Papa sits at the head.\nThree. The boathouse is for Papa only.\nFour. Don't look at the walls when they move.\n\nI saw Papa's boathouse number written on his hand.")
R('v1', 'abel', "The Mire keeps what it loves.\nThe new boy is strong. He will sit at our table forever.", '[muttering, feverish]'); R('v2', 'abel', "Must not forget. Silt eats the memory... silt eats the memory... silt eats the...", '[muttering, trailing off]')
R('w1', 'mae', "Abel changed the boathouse code again. He can't hold numbers in his head anymore, so he hides them round the house like a squirrel."); R('w2', 'mae', "Grace knows the first. God knows where the middle one went.", '[whispering]')
R('c1', 'mae', "The key is where he won't look. Abel can't tell the time any more, not since the river. The only hour he knows is supper.\n\nSet the hall clock to it. Then keep quiet.")
R('d1', 'mae', "We buried Grace at the chapel in March. Nine years old. Abel went down under the chapel that night, and asked for her back.\n\nNow there is a place laid for her every evening, and he talks to it. But last night, I heard small wet feet on the stairs.", '[grieving]')
R('e1', 'nora', "Levee fails, six lost... the pastor and his choir, who would not leave the building. The singing went on for an hour after the water closed over the roof.")
R('t1', 'toll', "Don't shoot unless you got to. Them singers come to noise. Blind as roots. The harpoon don't make no noise.\n\nI wound the footbridge up and threw the handle in my old wreck. It can't swim. I hope to God it can't swim.")
R('pr1', 'pastor', "Three sluices hold the river back: one in the yard, one by the altar, one under the bell.\n\nThere is a thing down there with a pulse. While it beats, nothing buried in Hollowmere will stay buried. God forgive us. We have been singing to it.")
R('k1', 'mae', "I can hear them through the door, and it is the loveliest thing. If you find a woman singing by herself in the dark, that will be me. Don't call my name. I might answer.", '[dreamy, unravelling]')
R('l1', 'mae', "House rules for boarders. Mr. Pell, room at the top of the stairs, paid through spring.\n\nHe went into the water with the rest, and he came home with the rest. But he won't use the floor any more. Says it's still wet.\n\nListen for his fingernails. He can't abide a light held on him. If he comes down, hurt him and he'll go back up.\n\nI still leave his supper on top of the wardrobe.", '[hushed, matter-of-fact]')
for k, d in enumerate(D): R(f'u_{k}', 'grace', f'The first number is {d}.'); R(f'v_{k}', 'abel', f'The boathouse lock... second turn is {d}.', '[muttering]'); R(f'w_{k}', 'mae', f'He scratched the last digit into the bench here. {d.capitalize()}.')
S = [ # name, seconds, takes, prompt, finishing
  ('gun', 2.0, 3, 'Single 9mm handgun gunshot fired indoors, extremely loud sharp transient crack, punchy low-end thump, short wooden room reverb tail, realistic close-up recording, no music', None),
  ('shotgun', 2.8, 3, 'Single 12 gauge double-barrel shotgun blast fired indoors, massive deep explosive boom, sharp attack, heavy bass, long rolling reverberant tail, realistic close-up recording, no music', None),
  ('reload', 1.4, 1, 'Pistol reload: magazine ejected, new magazine slapped in, slide racked, crisp metallic close-up, no music', None),
  ('sgreload', 2.0, 1, 'Double-barrel shotgun reload: break open, two shells dropped in, barrels snapped shut, crisp close-up, no music', None),
  ('dry', .6, 1, 'Empty handgun trigger dry fire single metallic click, close-up', None),
  ('roar', 3.0, 2, 'Huge drowned swamp monster roaring in fury, wet guttural, deep, terrifying, close-up, horror creature, no music', None),
  ('transform', 7.0, 1, 'Horrific body transformation: bones cracking and stretching, wet flesh tearing, thick mud bubbling, roots creaking and growing, intensifying, horror, no music', None),
  ('harpoon', 1.3, 1, 'Pneumatic speargun fired once: tight compressed air thump, elastic snap, steel bolt whistle, close-up, no music', None),
  ('flare', 2.4, 1, 'Flare pistol fired once: hollow pop, then a fierce hissing magnesium flare burning away, close-up, no music', None),
  ('hound', 2.0, 2, 'Drowned rotten dog snarling, wet gurgling growl rising to a lunge, monstrous, close-up, horror, no music', None),
  ('yelp', 1.2, 1, 'Monstrous wet dog yelp of pain, gargling, horror creature, no music', None),
  ('choir', 2.6, 2, 'Blind choir singer shrieking, a hymn note tearing into an inhuman layered scream, dissonant, terrifying horror, no music', None),
  ('guest', 1.4, 1, 'Sudden rush of dry straw and burlap, wooden joints cracking, a scarecrow snapping into motion, horror sting, no music', None),
  ('lodger', 1.8, 2, 'Emaciated drowned man shrieking through clenched teeth, thin rasping inhuman scream, sudden, close-up, terrifying horror, no music', None),
  ('skitter', 1.4, 2, 'Long fingernails and bare hands scuttling fast across a wooden ceiling overhead, dry scratching and light thumps, dust falling, horror, no music', None),
  ('hum', 9.0, 1, 'Seamless loop of a ghostly drowned church choir humming one slow dissonant chord, breathy, distant, wet stone reverb, unsettling horror ambience', None),
  ('bell', 4.0, 1, 'Single toll of a cracked rusty church bell, deep, long decay, distant across water, ominous, no music', None),
  ('wheel', 1.3, 1, 'Huge rusted iron valve wheel turning a quarter turn, loud grinding metal shriek, close-up, no music', None),
  ('whisper', 2.0, 1, 'Little girl ghost whispering unintelligibly, breathy, passing from ear to ear, horror, no music', None),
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

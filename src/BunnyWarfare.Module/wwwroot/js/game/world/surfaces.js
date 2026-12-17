import * as THREE from 'three';
import { GLSL_NOISE } from './util.js';

// Surface patterns use metres in world space. A destroyed section exposes rubble
// on the same triangles that still carry the building or the bridge.
const common = `
    varying vec3 vSurface, vDetail;
    uniform float floorY, span;
    ${GLSL_NOISE}
    float pixels;
    float cut(float at, float value) {
        float aa = clamp(pixels * .36, .003, .13);
        return smoothstep(at - aa, at + aa, value);
    }
    float detail(float freq) { return clamp(1.55 - pixels * freq * 2.4, 0., 1.); }
    float box(vec2 p, vec2 extent) {
        vec2 d = abs(p) - extent;
        return 1. - cut(0., max(d.x, d.y));
    }
    float line(float d, float halfWidth) { return 1. - cut(halfWidth, abs(d)); }
    vec2 grid(vec2 p, float period) { return (fract(p / period + .5) - .5) * period; }
    vec2 faceUV(vec3 p, vec3 n) {
        return abs(n.z) > abs(n.x) ? p.xy : p.zy;
    }
    vec3 plate(vec3 base, vec2 p, float period) {
        vec2 q = abs(grid(p, period));
        float seam = min(q.x, q.y);
        float tile = bwHash(floor(p / period));
        float rivet = length(q - .105);
        base *= .93 + .14 * tile;
        base *= 1. - .63 * line(seam, .019) * detail(3.);
        base += (.045 * line(seam - .042, .014) + .08 * line(rivet, .038)) * detail(5.);
        return base;
    }
`;

const city = `
    vec3 paint(vec3 p, vec3 n, float rim, out vec3 glow) {
        // A block has a consistently coloured cornice, windows and roof trim.
        vec2 block = p.xz * (4. / span);
        vec2 id = floor(block);
        vec2 q = (fract(block) - .5) * span * .25;
        float kind = mod(id.x + id.y * 3., 4.);
        vec3 neon = kind < 1. ? vec3(.02,.85,1.) : kind < 2. ? vec3(1.,.24,.44) :
            kind < 3. ? vec3(1.,.57,.04) : vec3(.42,.25,1.);
        vec3 brick = mix(vec3(.067,.086,.20), vec3(.41,.103,.119), bwHash(id + 7.));
        glow = vec3(0.);
        if (n.y < .66) {
            vec2 uv = faceUV(p, n);
            vec2 panel = uv / vec2(1.34, 1.62);
            vec2 f = fract(panel) - .5;
            float pane = box(f, vec2(.31,.28));
            float on = step(.36, bwHash(floor(panel) + id));
            vec3 c = brick * (.78 + .22 * fract(uv.y * 3.));
            c *= 1. - .63 * box(f, vec2(.36,.34));
            c += .16 * line(f.y + .31, .035);
            c = mix(c, vec3(.014,.042,.108) + .1 * neon, pane);
            vec3 lamp = mix(neon, vec3(1.,.68,.22), bwHash(id + 11.));
            glow = lamp * pane * on * (1.05 - .38 * f.y) * (.75 + .25 * cut(.014, abs(f.x)));
            glow += neon * .88 * smoothstep(.963,.99,rim);
            // The central avenue continues into the viaduct on each side.
            float arc = length(vec2(p.z - span*.5, max(0.,p.y - span*.013)));
            if (abs(n.x) > .84 && abs(p.x - span*.5) > span*.32 && arc < span*.029) {
                c = vec3(.012,.009,.038);
                glow = vec3(1.,.51,.094) * line(arc - span*.026,.057);
            }
            return c;
        }
        vec3 c = plate(mix(vec3(.20,.26,.4), vec3(.45,.39,.45), bwHash(id)), p.xz, 1.55);
        float border = max(abs(q.x), abs(q.y));
        if (border > span * .092) {
            // Steel footbridges between blocks.
            c = plate(vec3(.135,.18,.28), p.xz, .82);
            float across = min(abs(q.x), abs(q.y));
            c += vec3(.5,.32,.06) * line(across - .62, .065);
        } else if (kind < 1.) {
            // Landing circle.
            float size = min(span * .051, 3.);
            vec2 pad = q / size;
            float radius = length(pad);
            c = mix(c, vec3(.065,.14,.22), .74 * (1. - cut(1., radius)));
            float marking = line(radius - .94, .031) + box(vec2(abs(pad.x) - .29, pad.y),vec2(.073,.44))
                + box(pad,vec2(.29,.067));
            c = mix(c, vec3(.96,.82,.39), min(1., marking) * .93);
        } else if (kind < 2.) {
            // A painted half court, two hoops and centre circle.
            vec2 court = q / (span * .075);
            float mark = line(max(abs(court.x) - .68, abs(court.y) - 1.), .022)
                + line(length(court) - .23, .017) + line(court.y, .014) * (1. - cut(.68, abs(court.x)));
            c = mix(c, vec3(.05,.4,.42), box(court, vec2(.69,1.)) * .88);
            c = mix(c, vec3(.85,.20,.09), box(vec2(court.x,abs(court.y) - .77), vec2(.23,.22)));
            c = mix(c, vec3(.99,.88,.68), min(1., mark));
        } else {
            vec2 stripe = abs(q);
            c += vec3(.18,.18,.16) * line(max(stripe.x,stripe.y) - span * .069, .05);
        }
        c = mix(c, vec3(.048,.061,.118), cut(.45,rim));
        glow = neon * (line(rim - .75,.091) * 1.65 + smoothstep(.38,1.,rim) * .23);
        return c;
    }
`;

const foundry = `
    vec3 paint(vec3 p, vec3 n, float rim, out vec3 glow) {
        vec2 uv = faceUV(p,n);
        glow = vec3(1.,.119,.005) * 1.45 * exp(-max(0.,p.y) * 1.1);
        if (n.y < .64) {
            vec2 rib = abs(grid(uv, 1.9));
            float beam = min(min(rib.x,rib.y),abs(rib.x - rib.y) * .76);
            vec3 iron = mix(vec3(.27,.096,.061),vec3(.04,.053,.08),cut(.11,beam));
            iron += vec3(.24,.12,.04) * line(beam - .09,.027);
            glow += vec3(1.,.26,.018) * line(rib.y - .26,.047) * cut(.24,rib.x);
            return iron;
        }
        vec2 q = p.xz - span * .5;
        float octagon = max(max(abs(q.x),abs(q.y)), (abs(q.x) + abs(q.y)) * .707);
        float hub = 1. - cut(.196 * span, octagon);
        vec3 c = plate(mix(vec3(.165,.23,.265),vec3(.34,.167,.1),hub), p.xz, 1.9);
        vec2 grate = abs(grid(q,.21));
        float slots = box(grate,vec2(.073,.024)) * detail(4.);
        c *= 1. - .32 * slots;
        float perimeter = max(abs(q.x),abs(q.y));
        c += vec3(.48,.31,.06) * line(perimeter - span * .35, .072);
        float stripe = cut(.5, fract((p.x + p.z) * 1.2));
        float band = max(cut(.16,rim), line(octagon - span * .147, .39));
        c = mix(c,mix(vec3(.024,.022,.035),vec3(.99,.57,.033),stripe),band);
        c = mix(c,vec3(.94,.39,.018),cut(.86,rim));
        float ring = line(octagon - span * .11, .13);
        c = mix(c, vec3(.027,.058,.084),1. - cut(.104 * span,octagon));
        glow += vec3(.035,.9,1.) * (ring + .32 * line(octagon - span * .118,.048));
        glow += vec3(1.,.27,.011) * line(rim - .92,.04);
        return c;
    }
`;

const canyon = `
    vec3 paint(vec3 p, vec3 n, float rim, out vec3 glow) {
        glow = vec3(0.);
        vec2 u = p.xz / span;
        float dx = u.x - .5 - .058 * sin(6.283185 * u.y);
        float dz = mod(u.y, .5) - .25;
        if (abs(dx) < .068 && abs(dz) < .03 && n.y > .52) {
            float board = floor(p.x / .42);
            vec3 wood = mix(vec3(.35,.133,.046),vec3(.67,.32,.094),bwHash(vec2(board,1.)));
            float seam = abs(grid(p.xz, .42).x);
            wood *= .86 + .2 * bwNoise(p.xz * vec2(12.,.9));
            wood *= 1. - .78 * line(seam,.018);
            wood = mix(wood,vec3(.086,.048,.045),line(abs(dz * span) - .021 * span,.06));
            return wood;
        }
        float wear = bwNoise(p.xz * .38);
        float grain = bwNoise(p.xz * 4.1 + p.y);
        float s = p.y * .61 + wear * .4 + .11 * sin(p.z * .57) + grain * .046;
        float layer = fract(s);
        vec3 rock = mix(vec3(.34,.057,.063), vec3(.69,.17,.066), .28 + .66 * layer);
        rock += vec3(.26,.17,.074) * line(layer - .79, .054);
        rock *= .81 + .19 * smoothstep(0.,.09,layer);
        vec3 sand = mix(vec3(.67,.183,.059),vec3(.94,.49,.155),smoothstep(.13,.96,wear));
        sand *= .91 + .14 * grain;
        float cap = smoothstep(.75,.95, n.y - rim * .2 + (wear - .5) * .22);
        return mix(rock,sand,cap) * (.74 + .26 * smoothstep(.1,2.4,p.y));
    }
`;

const castle = /* glsl */ `
    vec3 blocks(vec2 uv) {
        vec2 brick = uv / vec2(1.34,.66);
        brick.x += mod(floor(brick.y),2.) * .5;
        vec2 q = (.5 - abs(fract(brick) - .5)) * vec2(1.34,.66);
        float edge = min(q.x,q.y);
        float grain = bwNoise(uv * 4.);
        float variation = bwHash(floor(brick)) * .7 + grain * .3;
        vec3 c = mix(vec3(.29,.276,.29),vec3(.67,.58,.47),variation);
        c *= 1. - .56 * line(edge,.024) * detail(2.);
        c += .09 * line(edge - .055,.022) * detail(3.);
        return c;
    }
    vec3 paint(vec3 p, vec3 n, float rim, out vec3 glow) {
        glow = vec3(0.);
        vec2 d = abs(p.xz - span * .5);
        float outer = max(d.x,d.y), inner = min(d.x,d.y);
        float tower = length(d - .33 * span);
        if (n.y < .64) {
            vec2 uv = faceUV(p,n);
            vec3 c = blocks(uv);
            // Sandstone courses and recessed lancets, with moss at the waterline.
            c *= .55 + .45 * smoothstep(.18,2.4,p.y);
            c = mix(c,vec3(.08,.15,.035),1. - cut(.18 + .97 * bwNoise(p.xz),p.y));
            if (outer > .34 * span) {
                float dx = grid(uv,3.8).x;
                float arch = length(vec2(dx, max(p.y - 3.9,0.)));
                float surround = (1. - cut(.42,arch)) * cut(2.42,p.y);
                c += vec3(.24,.18,.1) * surround;
                float slit = (1. - cut(.235,arch)) * cut(2.57,p.y);
                c = mix(c,vec3(.045,.018,.024),slit);
                glow = vec3(1.,.34,.02) * .49 * slit * line(dx,.11);
                c *= 1. - .37 * line(p.y - 1.95,.11);
                c += .14 * line(p.y - 2.12,.09);
            }
            return c;
        }
        vec3 c = blocks(p.xz) * vec3(1.14,1.08,1.04);
        vec3 brass = vec3(.97,.51,.049);
        if (outer > span * .274 || tower < .112 * span) {
            float trim = tower < .112 * span ? tower - .069 * span : inner < .165 * span ? outer - .304 * span : 2.;
            c = mix(c, vec3(.15,.115,.115), line(trim,.19));
            return mix(c,brass,line(trim,.064)) * (1. - .19 * rim);
        }
        float wear = bwNoise(p.xz * .65);
        float grass = cut(.043 * span + .38 * wear,inner);
        float cover = max(abs(d.x - .105 * span),abs(d.y - .105 * span));
        grass *= cut(.036 * span,cover);
        vec3 lawn = mix(vec3(.067,.20,.043), vec3(.39,.61,.077), wear * .69 + .31 * bwNoise(p.xz * 4.));
        c = mix(c,lawn,grass);
        c *= 1. - .2 * line(inner - .039 * span,.085);
        // Gold compass rose set into the courtyard paving.
        float radius = length(d);
        float medallion = .071 * span;
        float star = min(inner + outer * .235, .7071 * ((outer - inner) + .32 * (outer + inner)));
        c = mix(c,vec3(.032,.118,.24),1. - cut(medallion,radius));
        float gold = line(radius - medallion,.19) + line(radius - .81 * medallion,.046)
            + 1. - cut(medallion * .215,star);
        return mix(c,brass,min(1.,gold));
    }
`;

const station = /* glsl */ `
    vec3 paint(vec3 p, vec3 n, float rim, out vec3 glow) {
        // Fold the six sectors to keep markings precisely aligned with the modules.
        vec2 v = abs(p.xz - span * .5);
        bool diagonal = .8660254 * v.y > .5 * v.x;
        vec2 axis = diagonal ? vec2(dot(v,vec2(.5,.8660254)),dot(v,vec2(.8660254,-.5))) : v;
        vec2 pod = axis - vec2(.33 * span,0.);
        float r = length(pod);
        bool hub = length(v) <= .168 * span;
        vec3 cyan = vec3(.017,.84,1.);
        vec3 lamp = hub ? vec3(1.,.36,.018) : diagonal ? cyan : vec3(.7,.12,1.);
        vec3 carbon = vec3(.026,.039,.096);
        vec3 white = vec3(.56,.64,.78);
        glow = vec3(0.);
        if (n.y < .61) {
            vec2 uv = faceUV(p,n);
            vec3 c = plate(carbon * 2.3,uv,1.25);
            c = mix(c,white,cut(.48,rim));
            c *= 1. - .49 * line(grid(uv,1.3).x,.08);
            float panel = line(grid(uv,1.45).y,.14);
            float windows = panel * cut(.08,abs(grid(uv,.58).x));
            glow = lamp * (1.7 * windows + .45 * line(p.y - .18,.14));
            return c;
        }
        float dist = hub ? length(v) : r;
        float radius = span * (hub ? .165 : .13);
        float ratio = dist / radius;
        vec3 c = plate(white,p.xz,1.56);
        if (ratio > 1.) {
            // Spokes and two outer escape routes.
            vec2 route = v.x < .165 * span && v.y > .25 * span ? vec2(v.x,v.y - .285788 * span) : axis;
            c = plate(carbon * 3.2,route,.7);
            float arrow = line(grid(route + vec2(.53 * abs(route.y),0.),1.8).x,.11);
            c += vec3(.76,.44,.03) * arrow * (1. - cut(.64,abs(route.y)));
            glow = cyan * line(abs(route.y) - span * .021,.072);
        } else {
            float ring = dist - .77 * radius;
            float pad = dist - (hub ? .49 : .43) * radius;
            c = mix(c, plate(carbon,p.xz,1.), 1. - cut(.12,pad));
            c = mix(c,carbon,line(ring,.39));
            float arc = line(ring,.105) + line(ring + .21,.036);
            glow += lamp * (arc * 1.53 + line(pad,.08));
            float dashed = cut(.36,fract((p.x + p.z) * .82));
            c = mix(c,carbon,line(ring - .74,.15) * dashed);
            if (hub) {
                float ray = abs(axis.y) + axis.x * .27;
                c = mix(c,white,1. - cut(.108 * radius,ray));
                glow += lamp * (1. - cut(.066 * radius,ray));
                glow += cyan * line(dist - .18 * radius,.1);
            } else {
                float bar = box(vec2(abs(pod.x) - .17 * radius,pod.y),vec2(.22,.24 * radius));
                bar = max(bar,box(pod,vec2(.17 * radius,.19)));
                c = mix(c,white,bar);
            }
        }
        c = mix(c,carbon,cut(.21,rim));
        glow += lamp * (1.66 * line(rim - .79,.095) + .26 * smoothstep(.49,1.,rim));
        return c;
    }
`;

const fleet = /* glsl */ `
    vec3 timber(vec2 uv) {
        float plank = floor(uv.x / .44);
        uv.y += bwHash(vec2(plank,4.)) * 4.;
        vec2 edge = abs(fract(uv / vec2(.44,3.8) + .5) - .5) * vec2(.44,3.8);
        float stain = bwHash(vec2(plank,floor(uv.y / 3.8)));
        vec3 c = mix(vec3(.48,.176,.052),vec3(.84,.427,.126),stain);
        c *= .86 + .24 * bwNoise(uv * vec2(20.,1.5));
        c *= 1. - .67 * line(min(edge.x,edge.y),.016) * detail(2.);
        c *= 1. - .72 * line(length(edge - vec2(.085,.096)),.029) * detail(4.);
        return c;
    }
    vec3 paint(vec3 p, vec3 n, float rim, out vec3 glow) {
        bool west = p.x < .5 * span;
        vec2 uv = west ? p.xz : span - p.xz;
        uv.x -= span * .27;
        float along = uv.y / span;
        float across = abs(uv.x) / span;
        vec3 brass = vec3(.91,.42,.045);
        vec3 colour = west ? vec3(.61,.022,.035) : vec3(.018,.089,.42);
        vec3 iron = vec3(.049,.031,.034);
        glow = vec3(0.);
        if (n.y < .65) {
            vec2 side = faceUV(p,n);
            vec3 c = timber(side.yx) * .46;
            float port = grid(side,3.32).x;
            c = mix(c,colour,line(p.y - 1.56,.68));
            c = mix(c,brass,line(abs(p.y - 1.56) - .68,.08));
            float frame = max(abs(port),abs(p.y - 1.56) * 1.2);
            c = mix(c,brass,1. - cut(.56,frame));
            c = mix(c,iron,1. - cut(.43,frame));
            glow = vec3(1.,.51,.045) * .86 * box(vec2(port,p.y - 3.43),vec2(.53,.43));
            return c;
        }
        if (uv.x > span * .14) {
            float edge = abs(abs(uv.y - span * .5) - span * .15);
            return mix(timber(uv) * 1.17,iron,line(edge - .018 * span,.088));
        }
        vec3 c = timber(uv);
        float mast = length(vec2(uv.x, min(abs(uv.y - span * .5),abs(uv.y - span * .83))));
        c = mix(c,iron,1. - cut(.019 * span,mast));
        c = mix(c,brass,line(mast - .018 * span,.065));
        // A grated hatch on the foredeck.
        vec2 hatch = vec2(uv.x,uv.y - .283 * span);
        c = mix(c,brass,box(hatch,vec2(1.69,2.1)));
        vec2 grate = abs(grid(hatch,.25));
        c = mix(c,mix(iron,vec3(.27,.073,.013),line(min(grate.x,grate.y),.041)),box(hatch,vec2(1.57,1.98)));
        float rail = max(rim, smoothstep(.118,.13,across));
        c = mix(c,colour,cut(.26,rail));
        return mix(c,brass, line(rail - .35,.091) + .75 * cut(.92,rail));
    }
`;

const patterns = { City: city, Foundry: foundry, Canyon: canyon, Castle: castle, Station: station, Fleet: fleet };
export const isVenue = theme => Object.hasOwn(patterns, theme);

export function venueMaterial(data, theme) {
    const steel = theme === 'Foundry' || theme === 'Station';
    const material = new THREE.MeshStandardMaterial({
        vertexColors: true, flatShading: theme !== 'Canyon', roughness: steel ? .67 : .9, metalness: steel ? .2 : 0,
    });
    material.customProgramCacheKey = () => 'venue-' + theme;
    material.onBeforeCompile = shader => {
        shader.uniforms.span = { value: data.width };
        shader.uniforms.floorY = { value: data.waterLevel };
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec2 bwInfo;
                attribute float bwContact, bwRim;
                varying vec3 vSurface, vDetail;`)
            .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
                vSurface = transformed;
                vDetail = vec3(bwInfo.x * (1. - bwContact), bwInfo.y, bwRim);`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
                ${common}
                ${patterns[theme]}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                vec3 normal3 = normalize(cross(dFdx(vSurface),dFdy(vSurface)));
                pixels = length(fwidth(vSurface));
                vec3 localPos = vSurface - vec3(0.,floorY,0.);
                ${theme === 'Station' ? 'if (localPos.y < 0.) discard;' : ''}
                vec3 glow;
                vec3 finish = paint(localPos, normal3, vDetail.z, glow);
                float damaged = smoothstep(.04,.54,vDetail.y);
                vec3 rubble = vec3(.23,.13,.099) * (.76 + bwNoise(vSurface.xz * 3.6));
                diffuseColor.rgb *= mix(finish,rubble,damaged) * (.16 + .84 * vDetail.x);`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                totalEmissiveRadiance += glow * (1. - damaged) * vDetail.x;`);
    };
    return material;
}

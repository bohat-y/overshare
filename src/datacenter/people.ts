/** People in the rooms. Each one can be hovered or clicked to read their ID card. */
import { Euler, Group, Matrix4, Quaternion, Vector3 } from 'three';
import type { Identity } from '../lib/identity';
import type { Crew } from '../lib/staff';
import { atOnce, type Steps } from '../lib/steps';
import { disposeTree } from '../three/character';
import { contact, hitBoxes, type Pickable } from './kit';
import { personSteps, type Pose } from './person';

export interface Resident {
  who: Identity;
  role: string;
  note: string;
  pose: Pose;
  at: readonly [x: number, z: number];
  /** Direction they face, 0 is towards the open side of the room. */
  turn: number;
  /** Camera direction once they are selected. */
  angle: number;
}

export const onShift = ({ who, role, note }: Crew): Pick<Resident, 'who' | 'role' | 'note'> => ({ who, role, note });

const HEIGHT: Record<Pose, number> = { stand: 1.9, tablet: 1.9, sit: 1.62 };

export interface People { group: Group; pick: Pickable; replace(index: number, next: Pick<Resident, 'who' | 'role' | 'note'>): void }

export function* peopleSteps(residents: readonly Resident[]): Steps<People> {
  const group = new Group(), list = [...residents];
  const figure = function* ({ who, pose, at: [x, z], turn }: Resident): Steps<Group> {
    const g = yield* personSteps(who.seed, pose, HEIGHT[pose]);
    g.position.set(x, pose === 'sit' ? 0.02 : 0, z);
    g.rotation.y = turn;
    group.add(g);
    return g;
  };
  const figures: Group[] = [];
  for (const resident of list) figures.push(yield* figure(resident));
  for (const { at: [x, z], pose } of list) group.add(pose === 'sit' ? contact(0.6, 0.6, x, z, 0.4) : contact(0.5, 0.4, x, z, 0.5));

  const boxes = hitBoxes([0.78, 1, 0.62], list.map(({ pose, at: [x, z], turn }) => {
    const h = HEIGHT[pose] + 0.06;
    return new Matrix4().compose(new Vector3(x, h / 2, z), new Quaternion().setFromEuler(new Euler(0, turn, 0)), new Vector3(1, h, pose === 'sit' ? 1.4 : 1));
  }));
  group.add(boxes);

  return {
    group,
    pick: {
      mesh: boxes,
      distance: 6,
      beside: true,
      angle: (i) => list[i]!.angle,
      info(i) {
        const { who, role, note } = list[i]!;
        return {
          title: who.name, detail: role, note, hot: true, portrait: who,
          rows: [['ID', who.number], ['Date of birth', who.born], ['Address', who.address]],
        };
      },
    },
    replace(i, next) {
      const old = figures[i], before = list[i];
      if (!old || !before) return;
      list[i] = { ...before, ...next };
      group.remove(old);
      disposeTree(old);
      figures[i] = atOnce(figure(list[i]!));
    },
  };
}

import { FruitListbox, HelpDialog, VotesChart } from '../lib/vue.js';
import { FRUITS } from '../lib/data.js';

export default function VueLibraries() {
  const fruit = $signal<string>(FRUITS[0]);
  const votes = $signal<Record<string, number>>(Object.fromEntries(FRUITS.map((name) => [name, 0])));
  const helpOpen = $signal(false);
  const insideDialog = $signal(0);

  const vote = () => votes.set({ ...votes(), [fruit()]: votes()[fruit()] + 1 });

  return (
    <>
      <h1>Vue libraries</h1>

      <section>
        <h2>Headless UI Listbox</h2>
        <div class="row">
          <FruitListbox options={[...FRUITS]} value={fruit()} onChange={(value: string) => fruit.set(value)} />
          <button type="button" id="vote" onClick={vote}>
            Vote for {fruit()}
          </button>
        </div>
      </section>

      <section>
        <h2>vue-chartjs</h2>
        {/* The chart only shows data: it hydrates once it scrolls into view. */}
        <VotesChart load:visible votes={votes()} />
        <p id="votes">{FRUITS.map((name) => `${name} ${votes()[name]}`).join(', ')}</p>
      </section>

      <section>
        <h2>Headless UI Dialog</h2>
        <button type="button" id="open-help" onClick={() => helpOpen.set(true)}>
          Open the Vue dialog
        </button>
        <HelpDialog open={helpOpen()} title="Opened from Fluixi" onClose={() => helpOpen.set(false)}>
          <p>
            <button type="button" id="inside-vue-dialog" onClick={() => insideDialog.set(insideDialog() + 1)}>
              Fluixi button, clicked {insideDialog()}
            </button>
          </p>
        </HelpDialog>
      </section>
    </>
  );
}

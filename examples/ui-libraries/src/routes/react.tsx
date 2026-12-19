import { ActionsMenu, ConfirmDialog, FruitSelect, SalesChart } from '../lib/react.js';
import { FRUIT_OPTIONS, MENU_ACTIONS, salesFor } from '../lib/data.js';

export default function ReactLibraries() {
  const points = $signal([1, 2, 3, 4, 5].map(salesFor));
  const fruit = $signal<string | null>('cherry');
  const lastAction = $signal('none yet');
  const confirmed = $signal(0);
  const insideDialog = $signal(0);

  return (
    <>
      <h1>React libraries</h1>

      <section>
        <h2>Recharts</h2>
        <div class="row">
          <button type="button" id="add-day" onClick={() => points.set([...points(), salesFor(points().length + 1)])}>
            Add a day
          </button>
          <span id="days">{points().length} days</span>
        </div>
        {/* The chart only shows data: it hydrates once it scrolls into view. */}
        <SalesChart load:visible points={points()} />
      </section>

      <section>
        <h2>react-select</h2>
        <div class="row">
          <div style="width: 16rem">
            <FruitSelect options={FRUIT_OPTIONS} value={fruit()} onChange={(value: string | null) => fruit.set(value)} />
          </div>
          <span id="fruit-picked">Picked in Fluixi: {fruit() ?? 'nothing'}</span>
          <button type="button" id="pick-mango" onClick={() => fruit.set('mango')}>
            Pick mango from Fluixi
          </button>
        </div>
      </section>

      <section>
        <h2>Radix UI</h2>
        <div class="row">
          <ConfirmDialog title="Archive the report?" onConfirm={() => confirmed.set(confirmed() + 1)}>
            <p>
              <button type="button" id="inside-dialog" onClick={() => insideDialog.set(insideDialog() + 1)}>
                Fluixi button, clicked {insideDialog()}
              </button>
            </p>
          </ConfirmDialog>
          <span id="confirmed">Confirmed {confirmed()} times</span>
          <ActionsMenu actions={MENU_ACTIONS} onAction={(action: string) => lastAction.set(action)} />
          <span id="last-action">Last action: {lastAction()}</span>
        </div>
      </section>
    </>
  );
}

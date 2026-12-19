// The Vue components, wrapped once for Fluixi pages.
import { fromVue } from '@fluixi/vue';
import VueFruitListbox from '../vue/FruitListbox.vue';
import VueHelpDialog from '../vue/HelpDialog.vue';
import VueVotesChart from '../vue/VotesChart.vue';

export const VotesChart = fromVue(VueVotesChart);
export const FruitListbox = fromVue(VueFruitListbox);
export const HelpDialog = fromVue(VueHelpDialog);

/* @refresh reload */
import { render } from '@solidjs/web';

import './index.css';
import { Root } from './router';

render(() => <Root />, document.getElementById('root') as HTMLElement);

// Assembles the demo site: the page and styles from demo/, the built engine from dist/.
import { cpSync, mkdirSync } from 'node:fs';

mkdirSync('_site/demo', { recursive: true });
cpSync('demo/index.html', '_site/index.html');
cpSync('demo/style.css', '_site/demo/style.css');
cpSync('dist', '_site/dist', { recursive: true });

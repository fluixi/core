import { version } from 'react';
import { version as domVersion } from 'react-dom';

it('runs react and react-dom of the same major', () => {
  expect(domVersion.split('.')[0]).toBe(version.split('.')[0]);
});

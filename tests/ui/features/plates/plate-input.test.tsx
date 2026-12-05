import { fireEvent, screen } from '@testing-library/react-native';

import { PlateInput, type PlateValue } from '@/features/plates/PlateInput';

import { renderWithProviders } from '../../../utils/render';

const last = (fn: jest.Mock) => fn.mock.calls.at(-1)?.[0] as PlateValue;

describe('PlateInput', () => {
  it('reads free text and shows how it understood it', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<PlateInput onChange={onChange} />);
    await fireEvent.changeText(screen.getByLabelText('رقم اللوحة'), '١٢٣٤ أ ب ج');
    expect(screen.getByLabelText('اللوحة: ا ب ج 1234')).toBeOnTheScreen();
    expect(last(onChange)).toEqual({ plate: { letters: 'ابج', digits: '1234', unknown: '' }, error: null });
  });

  it('reads spoken words', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<PlateInput onChange={onChange} />);
    await fireEvent.changeText(screen.getByLabelText('رقم اللوحة'), 'سين صاد خمسة سبعة');
    expect(screen.getByLabelText('اللوحة: س ص 57')).toBeOnTheScreen();
  });

  it('shows the problem only when asked', async () => {
    const onChange = jest.fn();
    const { rerender } = await renderWithProviders(<PlateInput onChange={onChange} />);
    await fireEvent.changeText(screen.getByLabelText('رقم اللوحة'), 'ابج');
    expect(last(onChange).error).toBe('أدخل أرقام اللوحة.');
    expect(screen.queryByText('أدخل أرقام اللوحة.')).toBeNull();
    await rerender(<PlateInput onChange={onChange} showErrors />);
    expect(screen.getByText('أدخل أرقام اللوحة.')).toBeOnTheScreen();
  });

  it('works with boxes, capped at 3 letters and 4 digits, and keeps the plate when switching', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<PlateInput onChange={onChange} />);
    await fireEvent.changeText(screen.getByLabelText('رقم اللوحة'), 'ا ب 12');

    await fireEvent.press(screen.getByRole('tab', { name: 'مربعات' }));
    expect(screen.getByLabelText('حروف اللوحة')).toHaveDisplayValue('ا ب');
    expect(screen.getByLabelText('أرقام اللوحة')).toHaveDisplayValue('12');

    await fireEvent.changeText(screen.getByLabelText('حروف اللوحة'), 'ا ب ج د');
    await fireEvent.changeText(screen.getByLabelText('أرقام اللوحة'), '٩٨٧٦٥');
    expect(last(onChange).plate).toEqual({ letters: 'ابج', digits: '9876', unknown: '' });

    await fireEvent.press(screen.getByRole('tab', { name: 'كتابة حرة' }));
    expect(screen.getByLabelText('رقم اللوحة')).toHaveDisplayValue('ا ب ج 9876');
  });
});

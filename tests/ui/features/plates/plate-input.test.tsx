import { fireEvent, screen } from '@testing-library/react-native';

import { PlateInput, type PlateValue } from '@/features/plates/PlateInput';

import { renderWithProviders } from '../../../utils/render';

const last = (fn: jest.Mock) => fn.mock.calls.at(-1)?.[0] as PlateValue;
const letters = () => screen.getByLabelText('حروف اللوحة');
const digits = () => screen.getByLabelText('أرقام اللوحة');

describe('PlateInput', () => {
  it('fills all the boxes from a whole plate, pasted or spoken', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<PlateInput onChange={onChange} />);
    await fireEvent.changeText(letters(), '١٢٣٤ أ ب ج');
    expect(last(onChange)).toEqual({ plate: { letters: 'ابج', digits: '1234', unknown: '' }, error: null });
    expect(digits()).toHaveDisplayValue('1234');

    await fireEvent.press(screen.getByRole('button', { name: 'مسح اللوحة' }));
    await fireEvent.changeText(letters(), 'سين صاد خمسة سبعة');
    expect(last(onChange).plate).toMatchObject({ letters: 'سص', digits: '57' });
  });

  it('shows the problem only when asked', async () => {
    const onChange = jest.fn();
    const { rerender } = await renderWithProviders(<PlateInput onChange={onChange} />);
    await fireEvent.changeText(letters(), 'ابج');
    expect(last(onChange).error).toBe('أدخل أرقام اللوحة.');
    expect(screen.queryByText('أدخل أرقام اللوحة.')).toBeNull();
    await rerender(<PlateInput onChange={onChange} showErrors />);
    expect(screen.getByText('أدخل أرقام اللوحة.')).toBeOnTheScreen();
  });

  it('caps the boxes at 3 letters and 4 digits, and says once when all are full', async () => {
    const onChange = jest.fn();
    const onComplete = jest.fn();
    await renderWithProviders(<PlateInput onChange={onChange} onComplete={onComplete} />);
    await fireEvent.changeText(letters(), 'ا ب ج د');
    await fireEvent.changeText(digits(), '٩٨٧');
    expect(onComplete).not.toHaveBeenCalled();
    await fireEvent.changeText(digits(), '٩٨٧٦٥');
    expect(last(onChange).plate).toEqual({ letters: 'ابج', digits: '9876', unknown: '' });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(last(onComplete).plate.digits).toBe('9876');
  });

  it('erasing past the first digit takes back a letter', async () => {
    const onChange = jest.fn();
    await renderWithProviders(<PlateInput onChange={onChange} />);
    await fireEvent.changeText(letters(), 'ابج');
    await fireEvent(digits(), 'keyPress', { nativeEvent: { key: 'Backspace' } });
    expect(last(onChange).plate).toMatchObject({ letters: 'اب', digits: '' });
  });
});

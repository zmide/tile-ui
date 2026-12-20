import { defineComponent, ref } from 'vue';
import { createFormStore, type FormControllerField } from '@tile-ui/core';
import { Form, FormField, FormItem, FormLabel, FormControl, Input, FormDescription, FormMessage, Button } from '@tile-ui/vue';

export default defineComponent({
	name: 'FormDemo',
	setup() {
		const submitted = ref('not submitted');
		const store = createFormStore({ email: '' }, (values) => {
			const errors: Record<string, { message: string }> = {};
			const email = String(values.email ?? '').trim();
			if (!email) errors.email = { message: 'Email is required.' };
			else if (!email.includes('@')) errors.email = { message: 'Enter a valid email.' };
			return errors;
		});
		const onSubmit = store.createSubmitHandler(
			(values) => {
				submitted.value = String(values.email ?? '');
			},
			() => {
				submitted.value = 'validation error';
			},
		);
		const onReset = () => {
			store.reset();
			submitted.value = 'reset';
		};

		return () => (
			<Form form={store}>
				<form class="component-preview__stack" novalidate onSubmit={onSubmit} onReset={onReset}>
					<FormField name="email">
						{{
							default: ({ field }: { field: FormControllerField }) => (
								<FormItem descriptionId="vue-form-email-help" messageId="vue-form-email-error">
									<FormLabel>Email</FormLabel>
									<FormControl>
										<Input
											type="email"
											placeholder="you@example.com"
											modelValue={String(field.value ?? '')}
											onUpdate:modelValue={(value: string) => field.onChange(value)}
										/>
									</FormControl>
									<FormDescription id="vue-form-email-help">We'll never share your email.</FormDescription>
									<FormMessage id="vue-form-email-error" />
								</FormItem>
							),
						}}
					</FormField>
					<div>
						<Button type="submit" size="sm">
							Submit
						</Button>{' '}
						<Button type="reset" size="sm" variant="outline">
							Reset
						</Button>
					</div>
					<p class="component-preview__text">Result: {submitted.value}</p>
				</form>
			</Form>
		);
	},
});

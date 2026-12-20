import { useState } from 'react';
import { Form, FormField, FormItem, FormLabel, FormControl, Input, FormDescription, FormMessage, Button, useForm } from '@tile-ui/react';

function DemoForm() {
	const form = useForm();
	const [submitted, setSubmitted] = useState('not submitted');
	const onSubmit = form.createSubmitHandler(
		(values) => {
			setSubmitted(String(values.email ?? ''));
		},
		() => {
			setSubmitted('validation error');
		},
	);

	return (
		<form
			className="component-preview__stack"
			noValidate
			onSubmit={onSubmit}
			onReset={() => {
				form.reset();
				setSubmitted('reset');
			}}>
			<FormField
				name="email"
				render={({ field }) => (
					<FormItem descriptionId="react-form-email-help" messageId="react-form-email-error">
						<FormLabel>Email</FormLabel>
						<FormControl>
							<Input
								type="email"
								placeholder="you@example.com"
								value={String(field.value ?? '')}
								onChange={(e) => field.onChange(e.target.value)}
								onBlur={field.onBlur}
							/>
						</FormControl>
						<FormDescription id="react-form-email-help">We'll never share your email.</FormDescription>
						<FormMessage id="react-form-email-error" />
					</FormItem>
				)}
			/>
			<div>
				<Button type="submit" size="sm">
					Submit
				</Button>{' '}
				<Button type="reset" size="sm" variant="outline">
					Reset
				</Button>
			</div>
			<p className="component-preview__text">Result: {submitted}</p>
		</form>
	);
}

export default function FormDemo() {
	return (
		<Form
			defaultValues={{ email: '' }}
			resolver={(values) => {
				const errors: Record<string, { message: string }> = {};
				const email = String(values.email ?? '').trim();
				if (!email) errors.email = { message: 'Email is required.' };
				else if (!email.includes('@')) errors.email = { message: 'Enter a valid email.' };
				return errors;
			}}>
			<DemoForm />
		</Form>
	);
}

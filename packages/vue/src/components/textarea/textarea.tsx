import { defineComponent, computed, h, onMounted, ref, useId } from 'vue';
import { getTextareaIds, getTextareaAriaProps } from '@tile-ui/core';
import styles from '@tile-ui/styles/scss/components/textarea.module.scss';

export const Textarea = defineComponent({
	name: 'Textarea',
	inheritAttrs: false,
	props: {
		label: String,
		error: String,
		helperText: String,
		required: { type: Boolean, default: false },
		id: String,
		placeholder: String,
		modelValue: String,
		defaultValue: String,
		readOnly: { type: Boolean, default: false },
		disabled: { type: Boolean, default: false },
	},
	emits: ['update:modelValue'],
	setup(props, { emit, attrs }) {
		const fallbackId = useId();
		const textareaId = computed(() => props.id || fallbackId);
		const ids = computed(() => getTextareaIds(textareaId.value));
		const ariaProps = computed(() => getTextareaAriaProps(ids.value, props.error, props.helperText));
		const textareaEl = ref<HTMLTextAreaElement | null>(null);

		onMounted(() => {
			if (!textareaEl.value) return;
			if (props.modelValue === undefined && props.defaultValue !== undefined) {
				textareaEl.value.value = props.defaultValue;
			}
		});

		function onInput(event: Event) {
			emit('update:modelValue', (event.target as HTMLTextAreaElement).value);
		}

		return () => {
			const children: any[] = [];

			if (props.label) {
				children.push(
					h(
						'label',
						{
							for: textareaId.value,
							class: [styles.label, props.required ? styles.required : ''],
						},
						props.label,
					),
				);
			}

			const describedBy =
				[attrs['aria-describedby'], ariaProps.value['aria-describedby']]
					.filter((value): value is string => typeof value === 'string' && value.length > 0)
					.filter((value, index, list) => list.indexOf(value) === index)
					.join(' ') || undefined;
			const ariaInvalid = ariaProps.value['aria-invalid'] ?? attrs['aria-invalid'];

			children.push(
				h('textarea', {
					...attrs,
					ref: textareaEl,
					id: textareaId.value,
					class: [styles.textarea, props.error ? styles.error : '', attrs.class],
					value: props.modelValue,
					placeholder: props.placeholder,
					readonly: props.readOnly,
					disabled: props.disabled,
					required: props.required,
					'aria-invalid': ariaInvalid,
					'aria-describedby': describedBy,
					onInput: [attrs.onInput, onInput].filter(Boolean),
				}),
			);

			if (props.error) {
				children.push(h('span', { id: ids.value.error, class: styles.errorText }, props.error));
			} else if (props.helperText) {
				children.push(h('span', { id: ids.value.helper, class: styles.helperText }, props.helperText));
			}

			return h('div', { class: styles.textareaWrapper }, children);
		};
	},
});

export default Textarea;

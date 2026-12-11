const CC_MOCK_URL = new URL("./cc-mock.mjs", import.meta.url).href;

// 拦截 ESM 解析，将 "cc" 映射到测试替身。
export async function resolve(specifier, context, nextResolve) {
    if (specifier === "cc") {
        return {
            shortCircuit: true,
            url: CC_MOCK_URL,
        };
    }
    return nextResolve(specifier, context);
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

router.post('/login', async (req, res) => {
    // 验证用户凭证
    const isValid = await validateCredentials(req.body)

    if (!isValid) {
        return res.status(401).send('认证失败')
    }

    // 生成临时令牌（示例使用Redis）
    const tempToken = crypto.randomBytes(32).toString('hex')
    const realToken = generateJWT(req.body.user) // 真实业务令牌

    // 存储映射关系（5分钟过期）
    await redisClient.setex(`temp:${tempToken}`, 300, realToken)

    // 获取目标跳转地址
    const redirectUrl = req.query.redirect_uri ||
        decodeURIComponent(req.body.redirect_uri)

    // 重定向到AM服务
    res.redirect(`${redirectUrl}?temp_token=${tempToken}`)
})
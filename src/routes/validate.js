// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

router.get('/verify', async (req, res) => {
    const { temp_token } = req.query

    try {
        const realToken = await redisClient.get(`temp:${temp_token}`)
        if (!realToken) {
            return res.status(410).json({ code: 4101, msg: "令牌已过期" })
        }

        // 删除已使用的临时令牌（一次性使用）
        await redisClient.del(`temp:${temp_token}`)

        res.json({
            code: 200,
            token: realToken,
            user_info: decodeJWT(realToken)
        })
    } catch (error) {
        res.status(500).json({ code: 5001, msg: "服务器错误" })
    }
})
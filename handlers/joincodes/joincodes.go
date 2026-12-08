package joincodes

import (
	"go.laravel.com/db"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
)

const unknownCode = "参加コードが見つかりません"

type EnterJoinCode struct {
	Code string `json:"code"`
}

func (f *EnterJoinCode) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Code, rule.Required.Message(unknownCode)),
	)
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[EnterJoinCode]()
	if err != nil {
		return web.Fail(err)
	}

	room, err := models.FindRoomByJoinCode(r, form.Code)
	if db.IsNotFound(err) {
		return web.Invalid("code", unknownCode)
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("participants.create", "code", room.JoinCode)
}

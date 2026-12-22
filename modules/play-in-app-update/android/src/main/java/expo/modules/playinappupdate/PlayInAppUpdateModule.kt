package expo.modules.playinappupdate

import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Google Play のアプリ内更新（即時更新: Play の全画面で更新して再起動）を始める。
 * 始められたら true、Play が無い・配信前・即時更新が許されない等で始められなければ false。
 * false のとき JS 側は Play の作品ページを開く（lib/notifications/native-store-update.ts）。
 * 例外は投げない（版の確認・更新に失敗してもアプリはふつうに使えるようにする）。
 */
class PlayInAppUpdateModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PlayInAppUpdate")

    AsyncFunction("startImmediateUpdate") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      try {
        val manager = AppUpdateManagerFactory.create(activity)
        manager.appUpdateInfo
          .addOnSuccessListener { info ->
            val availability = info.updateAvailability()
            val available = availability == UpdateAvailability.UPDATE_AVAILABLE ||
              availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
            if (!available || !info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
              promise.resolve(false)
            } else {
              try {
                manager.startUpdateFlow(
                  info,
                  activity,
                  AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build()
                )
                promise.resolve(true)
              } catch (e: Exception) {
                promise.resolve(false)
              }
            }
          }
          .addOnFailureListener { promise.resolve(false) }
      } catch (e: Exception) {
        promise.resolve(false)
      }
    }
  }
}

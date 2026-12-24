import SwiftUI
import NotaPFKit

private struct CardEntrance: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var shown = false
    let index: Int

    func body(content: Content) -> some View {
        content
            .offset(y: reduced || shown ? 0 : 13)
            .opacity(reduced || shown ? 1 : 0.15)
            .onAppear {
                guard !shown else { return }
                withAnimation(reduced ? nil : .timingCurve(0.2, 0.75, 0.25, 1, duration: 0.33)
                    .delay(0.065 * Double(index))) { shown = true }
            }
    }
}

extension View {
    func cardEntrance(_ index: Int) -> some View { modifier(CardEntrance(index: index)) }
}

struct PressFeedback: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduced

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(configuration.isPressed ? 0.83 : 1)
            .scaleEffect(configuration.isPressed && !reduced ? 0.965 : 1)
            .animation(reduced ? nil : (configuration.isPressed ? .easeOut(duration: 0.08) :
                .interpolatingSpring(stiffness: 550, damping: 29)), value: configuration.isPressed)
    }
}

struct MonthlyAmount: View {
    let summary: Summary
    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        CountingAmount(summary: summary, cents: Double(summary.cents))
            .animation(reduced ? nil : .timingCurve(0.25, 0.1, 0.25, 1, duration: 0.51), value: summary.cents)
            .accessibilityLabel(summary.amount)
    }

    private struct CountingAmount: View, Animatable {
        let summary: Summary
        var cents: Double
        var animatableData: Double {
            get { cents }
            set { cents = newValue }
        }
        var body: some View { Text(summary.displayAmount(animatedCents: cents)) }
    }
}

struct WindReceipt: View {
    var month: String? = nil
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var flight = 0.0
    @State private var ripple = 0.0

    var body: some View {
        WindDrawing(progress: reduced ? 1 : flight, ripple: reduced ? 0 : ripple, lifted: month == nil)
            .aspectRatio(1, contentMode: .fit)
            .accessibilityHidden(true)
            .onAppear {
                guard flight == 0 else { return }
                withAnimation(reduced ? nil : .linear(duration: month == nil ? 1.26 : 1.46)) {
                    flight = 1
                }
            }
            .onChange(of: month) { _, _ in
                withAnimation(reduced ? nil : .linear(duration: 0.825)) { ripple += 1 }
            }
    }
}

private struct WindDrawing: View, Animatable {
    var progress: Double
    var ripple: Double
    let lifted: Bool
    var animatableData: AnimatablePair<Double, Double> {
        get { AnimatablePair(progress, ripple) }
        set { progress = newValue.first; ripple = newValue.second }
    }

    var body: some View {
        let f = WindFrame(progress: progress, lifted: lifted, ripple: ripple.truncatingRemainder(dividingBy: 1))
        let shoulder = UnitPoint(x: 242 / 520, y: 151 / 520)
        let tip = UnitPoint(x: 235 / 520, y: 464 / 520)
        GeometryReader { proxy in
            let unit = proxy.size.width / 520
            ZStack {
                Image("TopFold").resizable()
                    .scaleEffect(x: f.backWidth, y: 1, anchor: shoulder)
                    .rotationEffect(.degrees(f.backAngle), anchor: shoulder)
                Image("TailFold").resizable()
                    .scaleEffect(x: f.tailWidth, y: 1, anchor: tip)
                    .rotationEffect(.degrees(f.tailAngle), anchor: tip)
                Image("ReceiptLeaf").resizable()
            }
            .scaleEffect(x: f.scaleX, y: f.scaleY)
            .rotationEffect(.degrees(f.rotation))
            .offset(x: f.x * unit, y: f.y * unit)
        }
    }
}

struct PrintingReceipt: View {
    var authorized = false
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var elapsed = 0.0
    var body: some View {
        let duration = authorized ? 1330.0 : 1035.0
        ReceiptDrawing(elapsed: reduced ? duration : elapsed, authorized: authorized)
            .aspectRatio(1, contentMode: .fit)
            .accessibilityHidden(true)
            .onChange(of: authorized, initial: true) { _, _ in
                withAnimation(reduced ? nil : .linear(duration: abs(duration - elapsed) / 1000)) {
                    elapsed = duration
                }
            }
    }
}

private struct ReceiptDrawing: View, Animatable {
    var elapsed: Double
    let authorized: Bool
    var animatableData: Double {
        get { elapsed }
        set { elapsed = newValue }
    }

    var body: some View {
        Canvas { context, size in
            let frame = PrintFrame(elapsedMs: elapsed)
            let unit = size.width / 240
            context.scaleBy(x: unit, y: unit)
            var sheet = context
            sheet.translateBy(x: 120, y: 120)
            sheet.rotate(by: .degrees(frame.tilt))
            sheet.translateBy(x: -120, y: -120)
            let bounds = CGRect(x: 0, y: 0, width: 240, height: 240)
            sheet.draw(Image("Printer"), in: bounds)
            var teeth = Path()
            teeth.move(to: CGPoint(x: 0, y: frame.top))
            for i in 1...48 {
                teeth.addLine(to: CGPoint(x: Double(i * 5), y: frame.top + Double(i % 2) * 4))
            }
            teeth.addLine(to: CGPoint(x: 240, y: 172))
            teeth.addLine(to: CGPoint(x: 0, y: 172))
            teeth.closeSubpath()
            sheet.clip(to: teeth)
            sheet.draw(Image("Paper"), in: bounds)
            for index: Int32 in 0...7 {
                let y = frame.rowY(index: index)
                guard y <= 171 else { continue }
                let x = frame.rowX(y: y)
                let strong = index == 0 || index == 7
                let ink = strong ? Color(red: 88/255, green: 136/255, blue: 236/255) :
                    Color(red: 166/255, green: 193/255, blue: 245/255)
                var row = Path()
                row.move(to: CGPoint(x: x, y: y))
                row.addLine(to: CGPoint(x: x + frame.rowWidth(index: index), y: y))
                sheet.stroke(row, with: .color(ink.opacity(frame.rowOpacity(y: y))),
                             style: StrokeStyle(lineWidth: strong ? 8 : 5.5, lineCap: .round))
            }
            if authorized && frame.seal > 0 { drawSeal(&context, frame: frame) }
        }
    }

    private func drawSeal(_ context: inout GraphicsContext, frame: PrintFrame) {
        let r = 39 * frame.seal
        let circle = CGRect(x: 186 - r, y: 161 - r, width: 2*r, height: 2*r)
        context.fill(Path(ellipseIn: circle), with: .color(.white))
        context.fill(Path(ellipseIn: circle.insetBy(dx: r * 0.11, dy: r * 0.11)),
                     with: .color(Color(red: 16/255, green: 132/255, blue: 84/255)))
        var tick = Path()
        tick.move(to: CGPoint(x: 168, y: 161))
        tick.addLine(to: CGPoint(x: 181, y: 174))
        tick.addLine(to: CGPoint(x: 205, y: 148))
        context.stroke(tick.trimmedPath(from: 0, to: frame.check), with: .color(.white),
                       style: StrokeStyle(lineWidth: 8, lineCap: .round, lineJoin: .round))
    }
}

struct EmptyArtwork: View {
    let symbol: String
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var progress = 0.0

    var body: some View {
        ZStack {
            Circle().fill(Color.wash)
            Image(systemName: symbol).font(.system(size: 28)).foregroundStyle(Color.action).offset(x: -4, y: -3)
            Lens(progress: reduced ? 1 : progress)
        }
        .frame(width: 70, height: 70).accessibilityHidden(true)
        .onAppear { withAnimation(reduced ? nil : .linear(duration: 0.835)) { progress = 1 } }
    }

    private struct Lens: View, Animatable {
        var progress: Double
        var animatableData: Double {
            get { progress }
            set { progress = newValue }
        }
        var body: some View {
            Canvas { context, _ in
                context.translateBy(x: 49 - 29 * sin(.pi * progress), y: 48 - 15 * sin(.pi * progress * progress))
                var handle = Path()
                handle.move(to: .zero)
                handle.addLine(to: CGPoint(x: 15, y: 15))
                context.stroke(handle, with: .color(.action), style: StrokeStyle(lineWidth: 5, lineCap: .round))
                let glass = Path(ellipseIn: CGRect(x: -11, y: -11, width: 22, height: 22))
                context.fill(glass, with: .color(.paper.opacity(0.9)))
                context.stroke(glass, with: .color(.action), lineWidth: 3.5)
                var shine = Path()
                shine.move(to: CGPoint(x: -5, y: -2))
                shine.addLine(to: CGPoint(x: -2, y: -5))
                context.stroke(shine, with: .color(.action.opacity(0.5)), style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
            }
        }
    }
}
